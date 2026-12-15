"""Ingestion + visitor analytics. Bots are dropped; IPs only ever hashed."""
import hashlib
from datetime import timedelta

from django.conf import settings
from django.db.models import Count
from django.utils import timezone

from .models import TrackingEvent

ALLOWED_EVENT_TYPES = {
    "page_view", "cta_click", "search", "join_start", "join_submit",
    "donate_start", "donate_submit", "petition_view", "petition_sign",
    "media_view", "media_play", "media_click", "newsletter_subscribe",
    "pledge_submit", "shop_checkout", "contact_submit", "volunteer_submit",
    "form_start", "form_step", "form_error", "form_abandon", "form_complete",
}

# Only these metadata keys are stored (never raw form values)
SAFE_METADATA_KEYS = {"form", "step", "reason", "field", "fund", "kind", "slug", "product_id", "channel"}


def _daily_salt() -> str:
    return f"{settings.TRACKING_SALT}:{timezone.localdate().isoformat()}"


def hash_ip(ip: str) -> str:
    return hashlib.sha256(f"{_daily_salt()}:{ip}".encode()).hexdigest() if ip else ""


def device_class(user_agent: str) -> str:
    ua = (user_agent or "").lower()
    if any(b in ua for b in ("bot", "crawl", "spider", "preview", "monitor")):
        return "bot"
    if any(m in ua for m in ("mobile", "android", "iphone", "ipad")):
        return "mobile"
    return "desktop"


def client_ip(request) -> str:
    forwarded = (request.META.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    return forwarded or request.META.get("REMOTE_ADDR", "")


def ingest(events: list[dict], request) -> dict:
    """Store consented, non-bot events. Returns accepted/discarded counts."""
    ua = request.META.get("HTTP_USER_AGENT", "")
    device = device_class(ua)
    accepted = discarded = 0
    if device == "bot":
        return {"accepted": 0, "discarded": len(events)}
    rows = []
    seen_sessions = set(TrackingEvent.objects.values_list("session_id", flat=True))
    for e in events:
        etype = str(e.get("event_type", "")).strip()
        if etype not in ALLOWED_EVENT_TYPES or not e.get("visitor_id") or not e.get("session_id"):
            discarded += 1
            continue
        session_id = str(e["session_id"])[:64]
        is_visit_start = session_id not in seen_sessions and etype == "page_view"
        seen_sessions.add(session_id)
        safe_meta = {k: e["metadata"][k] for k in SAFE_METADATA_KEYS if k in (e.get("metadata") or {})} \
            if isinstance(e.get("metadata"), dict) else {}
        rows.append(TrackingEvent(
            visitor_id=str(e["visitor_id"])[:64], session_id=session_id,
            device_id=str(e.get("device_id") or e["visitor_id"])[:64], is_visit_start=is_visit_start,
            event_type=etype, path=str(e.get("path", ""))[:300],
            referrer=str(e.get("referrer", ""))[:500],
            utm_source=str(e.get("utm_source", ""))[:80],
            utm_medium=str(e.get("utm_medium", ""))[:80],
            utm_campaign=str(e.get("utm_campaign", ""))[:80],
            device=device, ip_hash=hash_ip(client_ip(request)),
            consent=bool(e.get("consent", False)),
            metadata=safe_meta))
    TrackingEvent.objects.bulk_create(rows)
    accepted = len(rows)
    return {"accepted": accepted, "discarded": discarded}


def visitor_stats(days: int = 30) -> dict:
    days = max(1, min(365, int(days)))
    since = timezone.now() - timedelta(days=days)
    qs = TrackingEvent.objects.filter(created_at__gte=since)
    by_type = dict(qs.values("event_type").annotate(n=Count("id")).values_list("event_type", "n"))
    recent_cutoff = timezone.now() - timedelta(minutes=30)
    recent = TrackingEvent.objects.filter(created_at__gte=recent_cutoff)
    abandon = qs.filter(event_type="form_abandon").values("metadata__form", "metadata__reason") \
        .annotate(n=Count("id")).order_by("-n")[:20]
    return {
        "period_days": days,
        "events": qs.count(),
        "unique_visitors": qs.values("visitor_id").distinct().count(),
        "unique_devices": qs.exclude(device_id="").values("device_id").distinct().count(),
        "visits": qs.filter(is_visit_start=True).count(),
        "recent_active_sessions_30m": recent.exclude(session_id="").values("session_id").distinct().count(),
        "recent_active_devices_30m": recent.exclude(device_id="").values("device_id").distinct().count(),
        "sessions": qs.values("session_id").distinct().count(),
        "form_abandonment": [{"form": r["metadata__form"] or "?", "reason": r["metadata__reason"] or "?",
                              "count": r["n"]} for r in abandon],
        "by_event_type": by_type,
        "top_pages": list(qs.filter(event_type="page_view").values("path")
                           .annotate(n=Count("id")).order_by("-n")[:10]),
        "top_referrers": list(qs.exclude(referrer="").values("referrer")
                               .annotate(n=Count("id")).order_by("-n")[:10]),
        "top_campaigns": list(qs.exclude(utm_campaign="").values("utm_campaign", "utm_source")
                               .annotate(n=Count("id")).order_by("-n")[:10]),
        "devices": dict(qs.values("device").annotate(n=Count("id")).values_list("device", "n")),
        "funnel": {
            "page_views": by_type.get("page_view", 0),
            "join_submit": by_type.get("join_submit", 0),
            "donate_submit": by_type.get("donate_submit", 0),
            "petition_sign": by_type.get("petition_sign", 0),
            "media_play": by_type.get("media_play", 0),
        },
    }


def purge_old_events(days: int = 365) -> int:
    cutoff = timezone.now() - timedelta(days=days)
    deleted, _ = TrackingEvent.objects.filter(created_at__lt=cutoff).delete()
    return deleted
