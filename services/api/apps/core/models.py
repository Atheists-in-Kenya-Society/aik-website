from django.conf import settings
from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class AuditLog(TimeStampedModel):
    """Who/what changed money- or member-bearing state, and when."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="aik_audit_logs"
    )
    action = models.CharField(max_length=80, db_index=True)
    detail = models.CharField(max_length=1000, blank=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.action} @ {self.created_at:%Y-%m-%d %H:%M}"


def audit(user, action: str, detail: str = "") -> AuditLog:
    return AuditLog.objects.create(user=user if getattr(user, "is_authenticated", False) else None,
                                   action=action, detail=detail[:1000])
