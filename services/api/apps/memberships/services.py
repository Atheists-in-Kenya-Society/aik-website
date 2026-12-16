"""Membership application service: draft -> fee payment -> activation."""
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.notifications.models import Notification
from apps.payments import services as payments
from apps.payments.models import Payment
from .models import Member, new_member_ref


def save_draft(data: dict, draft_id: int | None = None) -> Member:
    if draft_id:
        member, created = Member.objects.get_or_create(id=draft_id, defaults={"draft_data": data})
        if not created:
            member.draft_data = {**(member.draft_data or {}), **data}
            member.save(update_fields=["draft_data", "updated_at"])
        return member
    return Member.objects.create(draft_data=data)


@transaction.atomic
def apply(data: dict, client=None) -> tuple[Member, Payment]:
    """Create/upgrade a member and initiate the fee STK Push. Raises ValueError
    for validation problems; DarajaError propagates (member stays retryable)."""
    fee = settings.AIK_FEES_KSH.get(data["membership_type"])
    if not fee:
        raise ValueError(f"No fee configured for membership type '{data['membership_type']}'")
    member_ref = new_member_ref()
    draft_id = data.get("draft_id")
    fields = {
        "member_ref": member_ref,
        "full_name": data["full_name"].strip(),
        "email": data["email"].strip(),
        "phone": data["phone"],  # already normalised by the serializer
        "county": data.get("county", ""),
        "date_of_birth": data.get("date_of_birth"),
        "gender": data.get("gender", ""),
        "membership_type": data["membership_type"],
        "status": Member.Status.PENDING_PAYMENT,
        "terms_accepted_at": timezone.now(),
        "sms_opt_in": bool(data.get("sms_opt_in")),
        "email_opt_in": bool(data.get("email_opt_in", True)),
    }
    if draft_id:
        updated = Member.objects.filter(id=draft_id).update(**fields)
        member = Member.objects.get(id=draft_id) if updated else Member.objects.create(**fields)
    else:
        member = Member.objects.create(**fields)
    payment = payments.initiate_stk(
        purpose=Payment.Purpose.MEMBERSHIP, amount_ksh=fee, phone=member.phone,
        email=member.email, name=member.full_name, member_ref=member_ref,
        description="AIK Membership", client=client)
    return member, payment


def activate_member(payment: Payment) -> Member | None:
    """Called by the payment_paid receiver. Safe to call more than once."""
    if payment.purpose != Payment.Purpose.MEMBERSHIP or not payment.member_ref:
        return None
    member = Member.objects.filter(member_ref=payment.member_ref).first()
    if member is None:
        return member
    today = timezone.localdate()
    months = settings.AIK_MEMBERSHIP_MONTHS
    # calendar-accurate month addition
    year, month = today.year + (today.month - 1 + months) // 12, (today.month - 1 + months) % 12 + 1
    expiry = today.replace(year=year, month=month)
    was_active = member.status == Member.Status.ACTIVE and member.expiry_date and member.expiry_date >= today
    member.status = Member.Status.ACTIVE
    if not was_active:
        member.joined_date = today
        member.expiry_date = expiry
    else:
        # renewal: extend from current expiry
        cur = member.expiry_date
        year, month = cur.year + (cur.month - 1 + months) // 12, (cur.month - 1 + months) % 12 + 1
        member.expiry_date = cur.replace(year=year, month=month)
    member.save(update_fields=["status", "joined_date", "expiry_date", "updated_at"])
    return member


def expiry_reminder_due(member: Member) -> bool:
    return bool(member.expiry_date and member.status == Member.Status.ACTIVE
                and timedelta(0) <= (member.expiry_date - timezone.localdate()) <= timedelta(days=30))


def get_member_for_user(user):
    return Member.objects.filter(user=user).first()


def register_account(username, password, email, full_name="", phone=""):
    """Create a login account linked to a (draft) member profile for the portal."""
    from django.contrib.auth import get_user_model
    User = get_user_model()
    if User.objects.filter(username=username).exists():
        raise ValueError("Username already taken.")
    user = User.objects.create_user(username=username, password=password, email=email, first_name=full_name[:150])
    phone_n = phone or ""
    member = Member.objects.create(
        user=user, full_name=full_name, email=email, phone=phone_n,
        status=Member.Status.DRAFT)
    return user, member


def renew_for_member(member, client=None):
    """STK Push for the renewal fee, reusing the existing member_ref so the
    payment_paid receiver re-activates/extends the same membership."""
    fee = settings.AIK_FEES_KSH.get(member.membership_type)
    if not fee:
        raise ValueError("No fee configured for this membership type.")
    return payments.initiate_stk(
        purpose=Payment.Purpose.MEMBERSHIP, amount_ksh=fee, phone=member.phone,
        email=member.email, name=member.full_name, member_ref=member.member_ref,
        description="AIK Renewal", client=client)


def send_renewal_reminders(now=None) -> dict:
    """30d/7d expiry reminders (deduped via Notification.related_ref) + expire overdue."""
    from apps.notifications import services as notify
    today = timezone.localdate()
    counts = {"reminded": 0, "expired": 0}
    members = Member.objects.filter(status=Member.Status.ACTIVE, expiry_date__isnull=False)
    for member in members:
        days = (member.expiry_date - today).days
        if days < 0:
            member.status = Member.Status.EXPIRED
            member.save(update_fields=["status", "updated_at"])
            counts["expired"] += 1
            continue
        for window in (30, 7):
            if days <= window:
                ref = f"renewal:{member.member_ref}:{member.expiry_date}:{window}d"
                if not Notification.objects.filter(related_ref=ref).exists():
                    msg = (f"AIK renewal reminder: your membership {member.member_ref} expires on "
                           f"{member.expiry_date}. Renew in your member portal or WhatsApp +254 799 919 666.")
                    if member.phone:
                        notify.queue_sms(member.phone, msg, related_ref=ref)
                    if member.email:
                        notify.queue_email(member.email, "Your AIK membership renewal", msg, related_ref=ref)
                    counts["reminded"] += 1
                break
    return counts


def link_member_by_email(user) -> Member | None:
    """Portal onboarding: if a member applied with this account's email (but
    has no login linked yet), attach the profile to the account automatically."""
    if not getattr(user, "email", ""):
        return None
    existing = Member.objects.filter(user=user).first()
    if existing:
        return existing
    candidate = (Member.objects.filter(email__iexact=user.email, user__isnull=True)
                 .exclude(status=Member.Status.DRAFT).order_by("-created_at").first())
    if candidate is None:
        return None
    candidate.user = user
    candidate.save(update_fields=["user", "updated_at"])
    return candidate
