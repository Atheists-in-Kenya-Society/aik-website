import secrets

from apps.core.models import TimeStampedModel
from django.conf import settings as dj_settings
from django.db import models
from django.utils import timezone


def new_member_ref() -> str:
    return f"AIK-{timezone.now():%Y}-{secrets.token_hex(4).upper()}"


class Member(TimeStampedModel):
    class Type(models.TextChoices):
        INDIVIDUAL = "individual"
        STUDENT = "student"

    class Status(models.TextChoices):
        DRAFT = "draft"
        PENDING_PAYMENT = "pending_payment"
        ACTIVE = "active"
        EXPIRED = "expired"
        SUSPENDED = "suspended"

    user = models.OneToOneField(dj_settings.AUTH_USER_MODEL, null=True, blank=True,
                                on_delete=models.SET_NULL, related_name="member_profile")
    member_ref = models.CharField(max_length=40, unique=True, null=True, blank=True, db_index=True)
    full_name = models.CharField(max_length=190, blank=True)
    email = models.EmailField(blank=True, db_index=True)
    phone = models.CharField(max_length=20, blank=True, db_index=True)
    county = models.CharField(max_length=80, blank=True)
    membership_type = models.CharField(max_length=20, choices=Type.choices, default=Type.INDIVIDUAL)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=20, blank=True,
                              choices=[("female", "Female"), ("male", "Male"), ("non_binary", "Non-binary"),
                                       ("prefer_not_to_say", "Prefer not to say")])
    role_title = models.CharField(max_length=120, blank=True,
                                   help_text="Society role/title e.g. Volunteer Lead, Media Team (staff-specified)")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    draft_data = models.JSONField(default=dict, blank=True)
    terms_accepted_at = models.DateTimeField(null=True, blank=True)
    sms_opt_in = models.BooleanField(default=False)
    email_opt_in = models.BooleanField(default=True)
    joined_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)

    def __str__(self):  # pragma: no cover - trivial
        return self.member_ref or self.full_name or f"draft#{self.pk}"
