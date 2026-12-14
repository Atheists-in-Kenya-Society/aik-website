"""Notification service: queue-first API used by every other service."""
from . import providers
from .models import Notification


def queue_email(to: str, subject: str, body: str, related_ref: str = "") -> Notification:
    n = Notification.objects.create(channel=Notification.Channel.EMAIL, recipient=to,
                                    subject=subject, body=body, related_ref=related_ref)
    return dispatch(n)


def queue_sms(phone254: str, message: str, related_ref: str = "") -> Notification:
    n = Notification.objects.create(channel=Notification.Channel.SMS, recipient=phone254,
                                    body=message, related_ref=related_ref)
    return dispatch(n)


def dispatch(notification: Notification) -> Notification:
    try:
        if notification.channel == Notification.Channel.EMAIL:
            notification.provider_ref = providers.send_email(
                notification.recipient, notification.subject, notification.body)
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
