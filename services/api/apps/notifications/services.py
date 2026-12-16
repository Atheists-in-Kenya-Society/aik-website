"""Notification service: queue-first API used by every other service."""
from . import providers
from .branding import branded_html
from .models import Notification


def queue_email(to: str, subject: str = "", body: str = "", related_ref: str = "", template_key: str = "", context: dict | None = None, campaign: str = "", html_body: str = "") -> Notification:
    if template_key:
        subject, body = render_template(template_key, subject, body, context or {})
    n = Notification.objects.create(channel=Notification.Channel.EMAIL, recipient=to,
                                    subject=subject, body=body, related_ref=related_ref,
                                    template_key=template_key, campaign=campaign,
                                    html_body=html_body or branded_html(body))
    return dispatch(n)


def queue_sms(phone254: str, message: str = "", related_ref: str = "", template_key: str = "", context: dict | None = None, campaign: str = "") -> Notification:
    if template_key:
        _, message = render_template(template_key, "", message, context or {})
    n = Notification.objects.create(channel=Notification.Channel.SMS, recipient=phone254,
                                    body=message, related_ref=related_ref, template_key=template_key, campaign=campaign)
    return dispatch(n)


def dispatch(notification: Notification) -> Notification:
    try:
        if notification.channel == Notification.Channel.EMAIL:
            notification.provider_ref = providers.send_email(
                notification.recipient, notification.subject, notification.body,
                html_body=notification.html_body)
        else:
            notification.provider_ref = providers.send_sms(notification.recipient, notification.body)
        notification.status = Notification.Status.SENT
    except providers.SmsNotConfigured:
        notification.status = Notification.Status.LOGGED
    except Exception as exc:  # provider failure must not break the caller flow
        notification.status = Notification.Status.FAILED
        notification.provider_ref = str(exc)[:120]
    notification.save(update_fields=["status", "provider_ref", "updated_at"])
    return notification


def dispatch_pending(limit: int = 100) -> dict:
    counts = {"sent": 0, "failed": 0, "logged": 0}
    for n in Notification.objects.filter(status=Notification.Status.QUEUED)[:limit]:
        dispatch(n)
        counts[n.status] = counts.get(n.status, 0) + 1
    return counts


def render_template(key: str, subject_fallback: str = "", body_fallback: str = "",
                    context: dict | None = None) -> tuple[str, str]:
    """Render a stored template ({{placeholder}} substitution on str values)."""
    from .models import NotificationTemplate
    tpl = NotificationTemplate.objects.filter(key=key, is_active=True).first()
    if tpl is None:
        return subject_fallback, body_fallback
    def sub(text: str) -> str:
        out = text or ""
        for k, v in (context or {}).items():
            out = out.replace("{{" + str(k) + "}}", str(v))
        return out
    return sub(tpl.subject or subject_fallback), sub(tpl.body or body_fallback)


def notification_stats(days: int = 30) -> dict:
    from datetime import timedelta
    from django.db.models import Count
    from django.utils import timezone
    since = timezone.now() - timedelta(days=max(1, min(365, int(days))))
    qs = Notification.objects.filter(created_at__gte=since)
    return {
        "period_days": max(1, min(365, int(days))),
        "total": qs.count(),
        "by_channel": dict(qs.values("channel").annotate(n=Count("id")).values_list("channel", "n")),
        "by_status": dict(qs.values("status").annotate(n=Count("id")).values_list("status", "n")),
        "by_campaign": list(qs.exclude(campaign="").values("campaign").annotate(n=Count("id")).order_by("-n")[:10]),
        "by_template": list(qs.exclude(template_key="").values("template_key", "channel")
                            .annotate(n=Count("id")).order_by("-n")[:15]),
        "delivery_rate_pct": round(100 * qs.filter(status="sent").count() / qs.count(), 1) if qs.count() else 0.0,
    }
