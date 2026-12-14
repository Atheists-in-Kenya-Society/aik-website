from apps.core.models import TimeStampedModel
from django.db import models


class Notification(TimeStampedModel):
    """Outbox row: every SMS/email the platform sends is recorded here first."""

    class Channel(models.TextChoices):
        EMAIL = "email"
        SMS = "sms"

    class Status(models.TextChoices):
        QUEUED = "queued"
        SENT = "sent"
        FAILED = "failed"
        LOGGED = "logged"  # no provider configured (dev) — recorded, not sent

    channel = models.CharField(max_length=10, choices=Channel.choices)
    recipient = models.CharField(max_length=320)
    subject = models.CharField(max_length=255, blank=True)
    body = models.TextField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.QUEUED, db_index=True)
    provider_ref = models.CharField(max_length=120, blank=True)
    related_ref = models.CharField(max_length=80, blank=True, help_text="e.g. payment reference or ticket code")

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.channel} to {self.recipient} [{self.status}]"
