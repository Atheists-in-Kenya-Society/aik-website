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


class UserProfile(TimeStampedModel):
    """Avatar + self-deactivation state shared by members and staff."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name="aik_profile")
    avatar = models.ImageField(upload_to="avatars/", blank=True)
    deactivated_at = models.DateTimeField(null=True, blank=True, db_index=True,
                                          help_text="Set when the user deactivates; account is purged after 90 days")


class StaffSecurity(TimeStampedModel):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="aik_security")
    totp_secret = models.CharField(max_length=64, blank=True)
    totp_enabled = models.BooleanField(default=False)
    backup_code_hashes = models.JSONField(default=list, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    bio = models.TextField(blank=True, help_text="Short profile bio shown in the portal directory")
    email_verified = models.BooleanField(default=False)
    must_setup_2fa = models.BooleanField(default=False, db_index=True,
                                         help_text="Forced onboarding: portal stays on Security until TOTP is enabled")
    must_reset_password = models.BooleanField(default=False, db_index=True,
                                             help_text="Forced onboarding: staff must set a new password before the portal unlocks")
    setup_completed_at = models.DateTimeField(null=True, blank=True)


class StaffChallenge(TimeStampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    code_hash = models.CharField(max_length=160, help_text="Stores up to two summed hashes (code + challenge token)")
    method = models.CharField(max_length=8, default="email")
    expires_at = models.DateTimeField(db_index=True)
    attempts = models.PositiveSmallIntegerField(default=0)


class PasswordResetChallenge(TimeStampedModel):
    """One-time code proving ownership of the account email during reset."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                             related_name="password_reset_challenges")
    code_hash = models.CharField(max_length=64)
    expires_at = models.DateTimeField(db_index=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(null=True, blank=True)


class StaffInvite(TimeStampedModel):
    email = models.EmailField(db_index=True)
    role = models.CharField(max_length=80)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField(db_index=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    invited_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)

    @property
    def is_valid(self):
        from django.utils import timezone
        return self.accepted_at is None and self.expires_at > timezone.now()




class RolePolicy(TimeStampedModel):
    """Tap-to-select permission matrix for a named staff role.
    Matrix shape: {"payments": {"view": true, "export": true}, "events": {...}}
    Synced onto the same-named Django Group's permissions."""

    name = models.CharField(max_length=80, unique=True, db_index=True)
    description = models.CharField(max_length=255, blank=True)
    matrix = models.JSONField(default=dict, blank=True)

    def __str__(self):  # pragma: no cover - trivial
        return self.name


class SiteSetting(TimeStampedModel):
    """DB-backed feature toggles read by the public site (non-secret only)."""

    key = models.CharField(max_length=80, unique=True, db_index=True)
    value = models.JSONField(default=dict, blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="site_settings_updated")
