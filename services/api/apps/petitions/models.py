"""Petitions AIK endorses or leads. Strong verification: the national ID
number is stored only as an HMAC hash (unique per petition for dedupe)
plus its last 4 characters for staff recognition; contact ownership is
proven with an OTP code. Raw ID numbers are never persisted."""
from django.db import models

from apps.core.models import TimeStampedModel


class Petition(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "draft"
        LIVE = "live"
        CLOSED = "closed"
        SUBMITTED = "submitted"
        ARCHIVED = "archived"

    title = models.CharField(max_length=220)
    slug = models.SlugField(max_length=220, unique=True, db_index=True)
    summary = models.TextField(help_text="One-paragraph public summary")
    the_ask = models.TextField(help_text="The specific change/action being petitioned")
    target_authority = models.CharField(max_length=200, help_text="e.g. National Assembly, Registrar of Societies")
    body = models.TextField(blank=True)
    goal_count = models.PositiveIntegerField(default=1000)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT, db_index=True)
    endorsed_by_aik = models.BooleanField(default=True)
    image_url = models.URLField(blank=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.title} [{self.status}]"

    @property
    def live_signature_count(self) -> int:
        return self.signatures.filter(status=Signature.Status.VERIFIED).count()


class Signature(TimeStampedModel):
    class Status(models.TextChoices):
        VERIFIED = "verified"
        WITHDRAWN = "withdrawn"

    petition = models.ForeignKey(Petition, on_delete=models.CASCADE, related_name="signatures")
    full_name = models.CharField(max_length=190)
    id_hash = models.CharField(max_length=64, help_text="HMAC of the ID number — raw ID never stored")
    id_last4 = models.CharField(max_length=4)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    county = models.CharField(max_length=80, blank=True)
    constituency = models.CharField(max_length=120, blank=True)
    phone_verified = models.BooleanField(default=False)
    email_verified = models.BooleanField(default=False)
    consent_comms = models.BooleanField(default=False)
    is_member = models.BooleanField(default=False)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.VERIFIED, db_index=True)
    withdraw_token_hash = models.CharField(max_length=64, blank=True, help_text="HMAC of the one-time withdraw token")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["petition", "id_hash"], name="unique_signature_per_petition")]

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.full_name} → {self.petition.slug}"


class OtpChallenge(TimeStampedModel):
    """One-time codes proving control of a phone/email for petition signing."""

    contact_type = models.CharField(max_length=10, choices=[("phone", "Phone"), ("email", "Email")])
    contact_value = models.CharField(max_length=320, db_index=True,
                                     help_text="Normalised phone/email the code was sent to")
    code_hash = models.CharField(max_length=64)
    expires_at = models.DateTimeField()
    attempts = models.PositiveIntegerField(default=0)
    consumed_at = models.DateTimeField(null=True, blank=True)


class PetitionAttachment(TimeStampedModel):
    """Supporting material for a petition: briefs (documents), audio/video
    evidence, images, linked blogs/articles — uploaded files or external links."""

    class Kind(models.TextChoices):
        DOCUMENT = "document"
        AUDIO = "audio"
        VIDEO = "video"
        IMAGE = "image"
        BLOG = "blog"
        LINK = "link"

    petition = models.ForeignKey(Petition, on_delete=models.CASCADE, related_name="attachments")
    title = models.CharField(max_length=220)
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.DOCUMENT, db_index=True)
    description = models.TextField(blank=True)
    file = models.FileField(upload_to="petitions/", blank=True)
    external_url = models.URLField(blank=True, help_text="For blogs/videos/links hosted elsewhere")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):  # pragma: no cover - trivial
        return f"[{self.kind}] {self.title}"


class PetitionUpdate(TimeStampedModel):
    """A progress post on a petition (staff-published, shown publicly)."""

    petition = models.ForeignKey(Petition, on_delete=models.CASCADE, related_name="updates")
    title = models.CharField(max_length=220)
    body = models.TextField()

    class Meta:
        ordering = ["-created_at"]
