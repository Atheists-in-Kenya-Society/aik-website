"""Funds, pledges and expenses: summaries + lifecycle rules."""
from django.db.models import Sum

from apps.notifications import services as notify
from .models import Expense, Fund, Payment, Pledge, SponsorshipCase


def fund_summary(fund: Fund) -> dict:
    raised_qs = Payment.objects.filter(status=Payment.Status.PAID, purpose=Payment.Purpose.DONATION, fund=fund)
    raised = int(raised_qs.aggregate(s=Sum("amount_ksh"))["s"] or 0)
    spent = int(Expense.objects.filter(status=Expense.Status.VERIFIED, fund=fund)
                .aggregate(s=Sum("amount_ksh"))["s"] or 0)
    progress = None
    if fund.goal_ksh:
        progress = round(100 * raised / fund.goal_ksh, 1)
    return {
        "raised_ksh": raised,
        "spent_ksh": spent,
        "remaining_ksh": raised - spent,
        "goal_ksh": fund.goal_ksh,
        "progress_pct": progress,
        "donors": raised_qs.exclude(phone="").values("phone").distinct().count(),
        "pledges_new": fund.pledges.filter(status=Pledge.Status.NEW).count(),
    }


def case_summary(case: SponsorshipCase) -> dict:
    raised = int(Payment.objects.filter(status=Payment.Status.PAID,
                                        purpose=Payment.Purpose.DONATION,
                                        sponsorship_case=case).aggregate(s=Sum("amount_ksh"))["s"] or 0)
    return {"raised_ksh": raised, "target_ksh": case.target_ksh,
            "progress_pct": round(100 * raised / case.target_ksh, 1) if case.target_ksh else None}


def create_pledge(**data) -> Pledge:
    pledge = Pledge.objects.create(**data)
    fund_name = pledge.fund.title if pledge.fund else "AIK"
    msg = (f"Asante {pledge.donor_name}! Your pledge ({pledge.get_kind_display()} — "
           f"{pledge.description[:80]}) for {fund_name} is recorded. We'll be in touch.")
    if pledge.phone:
        notify.queue_sms(pledge.phone, msg, related_ref=f"pledge:{pledge.id}")
    if pledge.email:
        notify.queue_email(pledge.email, "Your AIK pledge is recorded", msg + "\n",
                           related_ref=f"pledge:{pledge.id}")
    return pledge


def notify_fund_donors(expense: Expense) -> int:
    """Tell opted-in donors how their fund was used (once per expense)."""
    if expense.fund_id is None:
        return 0
    from apps.notifications.models import Notification
    ref = f"fund-update:{expense.id}"
    if Notification.objects.filter(related_ref=ref).exists():
        return 0
    donors = (Payment.objects.filter(fund=expense.fund, purpose=Payment.Purpose.DONATION,
                                     status=Payment.Status.PAID, updates_consent=True)
              .exclude(email="").order_by("-created_at"))
    summary = fund_summary(expense.fund)
    sent = 0
    seen = set()
    for d in donors:
        if d.email in seen:
            continue
        seen.add(d.email)
        notify.queue_email(
            d.email, f"How your {expense.fund.title} donation was used",
            f"Asante for supporting {expense.fund.title}.\n\n"
            f"Your fund recently paid for: {expense.title} — KES {expense.amount_ksh:,}.\n"
            f"So far this fund has raised KES {summary['raised_ksh']:,} and put KES {summary['spent_ksh']:,} to work.\n\n"
            f"Thank you for making this possible.\n— Team Atheists In Kenya Society\n",
            related_ref=ref)
        sent += 1
    return sent


def verify_expense(expense: Expense, user) -> Expense:
    expense.status = Expense.Status.VERIFIED
    expense.verified_by = user
    expense.save(update_fields=["status", "verified_by", "updated_at"])
    notify_fund_donors(expense)
    return expense


def reject_expense(expense: Expense, user) -> Expense:
    expense.status = Expense.Status.REJECTED
    expense.verified_by = user
    expense.save(update_fields=["status", "verified_by", "updated_at"])
    return expense


DEFAULT_FUNDS = [
    {"slug": "buy-the-team-coffee", "title": "Buy the team coffee",
     "description": "Small treats that keep volunteers fuelled during events, outreach and long advocacy days.",
     "goal_ksh": None, "sort_order": 1},
    {"slug": "support-our-media-team", "title": "Support our media team",
     "description": "Cameras, data, editing software and transport for the media crew documenting AIK's work.",
     "goal_ksh": 250000, "sort_order": 2},
    {"slug": "sponsor-a-needy-athlete", "title": "Sponsor a needy atheist",
     "description": "Direct support for atheist students and families facing hardship because of their beliefs — school fees, exam costs, essentials.",
     "goal_ksh": 500000, "sort_order": 3},
    {"slug": "support-the-mission", "title": "Support the mission",
     "description": "General fund for advocacy, legal work, events and community building across Kenya.",
     "goal_ksh": None, "sort_order": 4},
    {"slug": "legal-defence-and-advocacy", "title": "Legal defence & advocacy",
     "description": "Court costs and public-interest litigation defending freedom of religion and belief.",
     "goal_ksh": 1000000, "sort_order": 5},
]


def seed_default_funds() -> int:
    created = 0
    for spec in DEFAULT_FUNDS:
        _, was_created = Fund.objects.get_or_create(slug=spec["slug"], defaults=spec)
        created += int(was_created)
    return created
