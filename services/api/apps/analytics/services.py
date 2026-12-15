"""Staff analytics: funnels + totals computed from the owning services' tables."""
from datetime import timedelta

from django.conf import settings
from django.db.models import Count, Sum
from django.utils import timezone

from apps.content.models import Article, Enquiry, Subscriber
from apps.events.models import Attendee, Event
from apps.memberships.models import Member
from apps.notifications import services as notify
from apps.payments.models import Payment
from apps.media.models import MediaItem
from apps.petitions.models import Petition
from apps.payments.finance import fund_summary
from apps.payments.models import Expense, Fund, Pledge
from apps.shop.models import Order
from apps.tracking.services import visitor_stats


def dashboard(days: int = 30) -> dict:
    days = max(1, min(365, int(days)))
    since = timezone.now() - timedelta(days=days)
    payments = Payment.objects.all()
    initiated = payments.count()
    paid = payments.filter(status=Payment.Status.PAID)
    members = Member.objects.all()
    upcoming = Event.objects.filter(starts_at__gte=timezone.now()).order_by("starts_at")[:5]

    def funnel(qs):
        total = qs.count()
        ok = qs.filter(status=Payment.Status.PAID).count()
        return {"initiated": total, "paid": ok,
                "conversion_pct": round(100 * ok / total, 1) if total else 0.0}

    return {
        "generated_at": timezone.now().isoformat(),
        "members": {
            "total": members.count(),
            "by_status": {s: members.filter(status=s).count() for s in Member.Status.values},
            "active": members.filter(status=Member.Status.ACTIVE).count(),
            "renewals_due_30d": members.filter(
                status=Member.Status.ACTIVE, expiry_date__lte=timezone.localdate() + timedelta(days=30),
                expiry_date__gte=timezone.localdate()).count(),
        },
        "payments": {
            "initiated": initiated,
            "paid_count": paid.count(),
            "paid_total_ksh": int(paid.aggregate(s=Sum("amount_ksh"))["s"] or 0),
            "paid_last_30d_ksh": int(paid.filter(created_at__gte=since).aggregate(s=Sum("amount_ksh"))["s"] or 0),
            "period_days": days,
            "by_purpose_paid_ksh": {
                p: int(paid.filter(purpose=p).aggregate(s=Sum("amount_ksh"))["s"] or 0)
                for p in Payment.Purpose.values},
            "membership_funnel": funnel(payments.filter(purpose=Payment.Purpose.MEMBERSHIP)),
            "donation_funnel": funnel(payments.filter(purpose=Payment.Purpose.DONATION)),
            "pending": payments.filter(status=Payment.Status.PENDING).count(),
        },
        "events": {
            "upcoming": [{"title": e.title, "starts_at": e.starts_at.isoformat(),
                          "rsvps": e.attendees.filter(status="confirmed").count(),
                          "waitlisted": e.attendees.filter(status="waitlisted").count(),
                          "capacity": e.capacity} for e in upcoming],
            "total_attendees": Attendee.objects.count(),
            "checked_in": Attendee.objects.filter(checked_in=True).count(),
        },
        "content": {
            "subscribers_confirmed": Subscriber.objects.filter(status=Subscriber.Status.SUBSCRIBED).count(),
            "enquiries_new": Enquiry.objects.filter(status=Enquiry.Status.NEW).count(),
            "articles_total": Article.objects.count(),
            "articles_drafts": Article.objects.filter(is_published=False).count(),
            "articles_by_category": {
                c: Article.objects.filter(category=c, is_published=True).count()
                for c in Article.objects.filter(is_published=True).values_list("category", flat=True).distinct()
            },
        },
        "shop": {"orders_paid": Order.objects.filter(status__in=["paid", "fulfilled"]).count()},
        "finance": {
            "funds": [{"slug": f.slug, "title": f.title, **fund_summary(f)}
                      for f in Fund.objects.filter(is_active=True).order_by("sort_order")],
            "expenses_verified_ksh": int(Expense.objects.filter(status=Expense.Status.VERIFIED)
                                         .aggregate(s=Sum("amount_ksh"))["s"] or 0),
            "expenses_pending_verification": Expense.objects.filter(status=Expense.Status.DRAFT).count(),
            "pledges_new": Pledge.objects.filter(status=Pledge.Status.NEW).count(),
            "pledges_by_kind": {k: Pledge.objects.filter(kind=k).count() for k in Pledge.Kind.values},
            "expenses_by_category_ksh": {
                c: int(Expense.objects.filter(status=Expense.Status.VERIFIED, category=c)
                       .aggregate(s=Sum("amount_ksh"))["s"] or 0)
                for c in Expense.objects.filter(status=Expense.Status.VERIFIED)
                .values_list("category", flat=True).distinct()},
        },
        "visitors": visitor_stats(days=days),
        "petitions": {
            "live": Petition.objects.filter(status="live").count(),
            "total_signatures": Petition.objects.count() and sum(
                p.live_signature_count for p in Petition.objects.all()) or 0,
            "active": [{"title": p.title, "slug": p.slug, "signatures": p.live_signature_count,
                        "goal": p.goal_count} for p in Petition.objects.filter(status="live")[:10]],
        },
        "media": {
            "published_items": MediaItem.objects.filter(is_published=True).count(),
            "total_plays": int(MediaItem.objects.aggregate(s=Sum("plays_count"))["s"] or 0),
        },
    }


def monthly_report_text() -> str:
    d = dashboard()
    m, p, e = d["members"], d["payments"], d["events"]
    return (
        "AIK monthly report\n"
        f"Members: {m['total']} total ({m['active']} active, {m['renewals_due_30d']} renewals due in 30d)\n"
        f"Payments: KES {p['paid_total_ksh']:,} paid all-time ({p['paid_last_30d_ksh']:,} last 30d), "
        f"{p['pending']} pending\n"
        f"Membership funnel: {p['membership_funnel']}\n"
        f"Donation funnel: {p['donation_funnel']}\n"
        f"Subscribers confirmed: {d['content']['subscribers_confirmed']}, "
        f"new enquiries: {d['content']['enquiries_new']}\n"
        f"Event attendees recorded: {e['total_attendees']} ({e['checked_in']} checked in)\n"
        f"Finances: verified expenses KES {d['finance']['expenses_verified_ksh']:,}, "
        f"{d['finance']['pledges_new']} new pledges, {d['finance']['expenses_pending_verification']} expenses awaiting verification\n"
        f"Petitions: {d['petitions']['live']} live, {d['petitions']['total_signatures']} verified signatures\n"
        f"Visitors ({d['visitors']['period_days']}d): {d['visitors']['unique_visitors']} unique, {d['visitors']['sessions']} sessions\n"
        f"Media: {d['media']['published_items']} items, {d['media']['total_plays']} plays\n"
    )


def send_monthly_report() -> int:
    sent = 0
    text = monthly_report_text()
    for email in settings.AIK_REPORT_EMAILS:
        notify.queue_email(email, "AIK monthly report", text, related_ref="monthly-report")
        sent += 1
    return sent


def timeseries(days: int = 30) -> dict:
    """Daily series for staff charts: filled zero-days, Africa/Nairobi dates."""
    from apps.petitions.models import Signature
    from apps.tracking.models import TrackingEvent
    days = max(1, min(365, int(days)))
    today = timezone.localdate()
    start = today - timedelta(days=days - 1)
    def bucket(qs, date_field="created_at"):
        out = {}
        for row in qs.values_list(date_field, "pk"):
            d = timezone.localtime(row[0]).date() if row[0] else None
            if d and start <= d <= today:
                out[d] = out.get(d, 0) + 1
        return out
    def amount_bucket(qs):
        out = {}
        for amount, created in qs.values_list("amount_ksh", "created_at"):
            d = timezone.localtime(created).date()
            if start <= d <= today:
                out[d] = out.get(d, 0) + (amount or 0)
        return out
    paid = Payment.objects.filter(status=Payment.Status.PAID, created_at__date__gte=start)
    initiated = Payment.objects.filter(created_at__date__gte=start)
    new_members = bucket(Member.objects.filter(created_at__date__gte=start))
    page_views = bucket(TrackingEvent.objects.filter(event_type="page_view", created_at__date__gte=start))
    signatures = bucket(Signature.objects.filter(status="verified", created_at__date__gte=start))
    paid_amounts = amount_bucket(paid)
    spent_amounts = amount_bucket(Expense.objects.filter(status=Expense.Status.VERIFIED, created_at__date__gte=start))
    labels, series = [], {k: [] for k in
                          ("paid_ksh", "initiated", "new_members", "page_views", "signatures", "spent_ksh")}
    initiated_b = bucket(initiated)
    for offset in range(days):
        d = start + timedelta(days=offset)
        labels.append(d.isoformat())
        series["paid_ksh"].append(paid_amounts.get(d, 0))
        series["initiated"].append(initiated_b.get(d, 0))
        series["new_members"].append(new_members.get(d, 0))
        series["page_views"].append(page_views.get(d, 0))
        series["signatures"].append(signatures.get(d, 0))
        series["spent_ksh"].append(spent_amounts.get(d, 0))
    return {"period_days": days, "labels": labels, "series": series}
