import hashlib
import hmac
import secrets

from apps.core.models import TimeStampedModel
from django.conf import settings
from django.db import models


class Article(TimeStampedModel):
    """Blog posts / press statements published on the platform."""

    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True)
    body = models.TextField()
    category = models.CharField(max_length=80, blank=True, db_index=True)
    author = models.CharField(max_length=120, blank=True)
    is_published = models.BooleanField(default=False, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    cover_image = models.ImageField(upload_to="articles/covers/", blank=True,
                                    help_text="Optional cover/banner image (shown in listings)")
    attachment = models.FileField(upload_to="articles/attachments/", blank=True,
                                  help_text="Optional downloadable file (PDF, document…)")
    # --- Editorial structure & design (Substack/Medium-style controls) ---
    author_bio = models.TextField(blank=True)
    appendix = models.TextField(blank=True)
    references = models.TextField(blank=True, help_text="One reference per line")
    footnotes = models.TextField(blank=True, help_text="One footnote per line")
    theme_color = models.CharField(max_length=20, default="navy",
                                   choices=[("navy", "AIK Navy"), ("orange", "AIK Orange"), ("sepia", "Sepia"), ("slate", "Slate")])
    heading_font = models.CharField(max_length=12, default="sans", choices=[("sans", "Sans-serif"), ("serif", "Serif")])
    body_font = models.CharField(max_length=12, default="sans",
                                 choices=[("sans", "Sans-serif"), ("serif", "Serif"), ("mono", "Monospace")])
    font_scale = models.CharField(max_length=4, default="m", choices=[("s", "Small"), ("m", "Medium"), ("l", "Large")])
    divider_style = models.CharField(max_length=12, default="line",
                                     choices=[("line", "Rule line"), ("orange", "Orange accent"), ("dots", "Dots"), ("none", "No divider")])
    numbered_sections = models.BooleanField(default=False)
    indent_paragraphs = models.BooleanField(default=False)

    def __str__(self):  # pragma: no cover - trivial
        return self.title


class Subscriber(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending"
        SUBSCRIBED = "subscribed"
        UNSUBSCRIBED = "unsubscribed"

    email = models.EmailField(unique=True, db_index=True)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING, db_index=True)
    token = models.CharField(max_length=64, unique=True, db_index=True)
    topics = models.JSONField(default=list, blank=True)
    sms_opt_in = models.BooleanField(default=False)
    whatsapp_opt_in = models.BooleanField(default=False)

    def confirm(self, token: str) -> bool:
        if not hmac.compare_digest(self.token, token or ""):
            return False
        self.status = self.Status.SUBSCRIBED
        self.save(update_fields=["status", "updated_at"])
        return True


def make_token(email: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), email.strip().lower().encode(), hashlib.sha256).hexdigest()


class Enquiry(TimeStampedModel):
    class Type(models.TextChoices):
        CONTACT = "contact"
        VOLUNTEER = "volunteer"
        MEDIA = "media"

    class Status(models.TextChoices):
        NEW = "new"
        HANDLED = "handled"

    type = models.CharField(max_length=20, choices=Type.choices, default=Type.CONTACT, db_index=True)
    name = models.CharField(max_length=190)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    subject = models.CharField(max_length=190, blank=True)
    message = models.TextField(blank=True)
    extra = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.NEW, db_index=True)


class InboundEmail(TimeStampedModel):
    message_id = models.CharField(max_length=255, unique=True)
    sender = models.EmailField()
    sender_name = models.CharField(max_length=190, blank=True)
    subject = models.CharField(max_length=255, blank=True)
    body = models.TextField(blank=True)
    received_at = models.DateTimeField(db_index=True)
    status = models.CharField(max_length=10, choices=Enquiry.Status.choices, default=Enquiry.Status.NEW, db_index=True)


class Resource(TimeStampedModel):
    """FoRB library, legal documents, press statements, media kit assets."""

    class Kind(models.TextChoices):
        FORB = "forb"
        LEGAL = "legal"
        PRESS = "press"
        MEDIA = "media"
        REPORT = "report"

    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, db_index=True)
    summary = models.TextField(blank=True)
    external_url = models.URLField(blank=True)
    file_url = models.URLField(blank=True, help_text="PDF/document URL (e.g. judgement)")
    topic = models.CharField(max_length=80, blank=True, db_index=True)
    year = models.PositiveIntegerField(null=True, blank=True)
    is_published = models.BooleanField(default=True, db_index=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"[{self.kind}] {self.title}"


class LegalCase(TimeStampedModel):
    title = models.CharField(max_length=255)
    court = models.CharField(max_length=120, blank=True)
    year = models.PositiveIntegerField(null=True, blank=True)
    summary = models.TextField(blank=True)
    outcome = models.CharField(max_length=255, blank=True)
    document_url = models.URLField(blank=True)

    def __str__(self):  # pragma: no cover - trivial
        return self.title
