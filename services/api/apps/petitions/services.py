"""Petition signing: OTP contact proof + hashed-ID dedupe (strong standard)."""
import hashlib
import hmac
import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from apps.core.phones import normalize_ke_phone
from apps.notifications import services as notify
from .models import OtpChallenge, Petition, Signature

_ID_RE = re.compile(r"^(\d{8}|[A-Z]\d{7,8}|\d{10,12})$")


def _hmac(value: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()


def normalize_contact(contact_type: str, value: str) -> str | None:
    value = (value or "").strip()
    if contact_type == "phone":
        return normalize_ke_phone(value)
    return value.lower() if "@" in value else None


def normalize_id_number(raw: str) -> str | None:
    cleaned = re.sub(r"[\s-]", "", (raw or "").upper())
    return cleaned if _ID_RE.match(cleaned) else None


def request_otp(contact_type: str, value: str) -> OtpChallenge:
    contact = normalize_contact(contact_type, value)
    if contact is None:
        raise ValueError("Enter a valid phone number or email for the code.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge = OtpChallenge.objects.create(
        contact_type=contact_type, contact_value=contact, code_hash=_hmac(f"otp:{code}"),
        expires_at=timezone.now() + timedelta(minutes=settings.OTP_TTL_MINUTES))
    msg = f"AIK petition code: {code} (expires in {settings.OTP_TTL_MINUTES} minutes). Do not share it."
    if contact_type == "phone":
        notify.queue_sms(contact, msg, related_ref="petition-otp")
    else:
        notify.queue_email(contact, "Your AIK petition code", msg + "\n", related_ref="petition-otp")
    return challenge


def verify_otp(contact_type: str, value: str, code: str) -> bool:
    contact = normalize_contact(contact_type, value)
    if contact is None or not re.fullmatch(r"\d{6}", code or ""):
        return False
    challenge = (OtpChallenge.objects.filter(contact_type=contact_type, contact_value=contact,
                                             consumed_at__isnull=True)
                 .order_by("-created_at").first())
    if challenge is None or challenge.expires_at < timezone.now():
        return False
    challenge.attempts += 1
    challenge.save(update_fields=["attempts", "updated_at"])
    if challenge.attempts > 5 or not hmac.compare_digest(challenge.code_hash, _hmac(f"otp:{code}")):
        return False
    challenge.consumed_at = timezone.now()
    challenge.save(update_fields=["consumed_at", "updated_at"])
    return True


def sign_petition(petition: Petition, *, full_name: str, id_number: str,
                  phone: str = "", email: str = "", otp_code: str = "",
                  county: str = "", constituency: str = "", consent_comms: bool = False,
                  is_member: bool = False) -> tuple[Signature, str]:
    """Returns (signature, withdraw_token). Withdraw token is shown once."""
    if petition.status != Petition.Status.LIVE:
        raise ValueError("This petition is not currently open for signing.")
    clean_id = normalize_id_number(id_number)
    if clean_id is None:
        raise ValueError("Enter a valid national ID number.")
    phone_n = normalize_ke_phone(phone) if phone else ""
    email_n = (email or "").strip().lower()
    if not phone_n and not email_n:
        raise ValueError("Provide a phone number or email so we can verify you.")
    if len((full_name or "").strip()) < 2:
        raise ValueError("Enter your full name as on your ID.")
    phone_verified = bool(phone_n and otp_code and verify_otp("phone", phone_n, otp_code))
    email_verified = bool(email_n and otp_code and verify_otp("email", email_n, otp_code))
    if not (phone_verified or email_verified):
        raise ValueError("Enter the 6-digit code sent to your phone/email to verify.")
    id_hash = _hmac(f"petition:{petition.id}:{clean_id}")
    if Signature.objects.filter(petition=petition, id_hash=id_hash).exists():
        raise ValueError("This ID has already signed this petition.")
    withdraw_token = secrets.token_urlsafe(24)
    signature = Signature.objects.create(
        petition=petition, full_name=full_name.strip(), id_hash=id_hash,
        id_last4=clean_id[-4:], phone=phone_n or "", email=email_n,
        county=county, constituency=constituency,
        phone_verified=phone_verified, email_verified=email_verified,
        consent_comms=bool(consent_comms), is_member=bool(is_member),
        withdraw_token_hash=_hmac(f"withdraw:{withdraw_token}"))
    contact = phone_n or email_n
    if phone_n:
        notify.queue_sms(phone_n, f"Asante {full_name.split()[0]}! You've signed '{petition.title}'. "
                                  f"To withdraw, use your withdrawal code from the website confirmation.",
                        related_ref=f"petition:{petition.slug}")
    return signature, withdraw_token


def withdraw_signature(petition: Petition, withdraw_token: str) -> Signature:
    sig = Signature.objects.filter(
        petition=petition, withdraw_token_hash=_hmac(f"withdraw:{withdraw_token or ''}")).first()
    if sig is None:
        raise ValueError("Invalid withdrawal code.")
    sig.status = Signature.Status.WITHDRAWN
    sig.save(update_fields=["status", "updated_at"])
    return sig


def notify_petition_launch(petition: Petition) -> int:
    """Email subscribers who opted into petitions + active members (email opt-in)."""
    from apps.content.models import Subscriber
    from apps.memberships.models import Member
    sent = 0
    subject = f"New AIK petition: {petition.title}"
    body = f"{petition.summary}\n\nThe ask: {petition.the_ask}\nTarget: {petition.target_authority}\n"
    for sub in Subscriber.objects.filter(status="subscribed"):
        if sub.topics and "petitions" not in sub.topics:
            continue
        notify.queue_email(sub.email, subject, body, related_ref=f"petition-launch:{petition.slug}")
        sent += 1
    for m in Member.objects.filter(status="active", email_opt_in=True).exclude(email=""):
        notify.queue_email(m.email, subject, body, related_ref=f"petition-launch:{petition.slug}")
        sent += 1
    return sent
