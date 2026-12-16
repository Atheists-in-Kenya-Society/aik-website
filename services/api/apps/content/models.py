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
    subtitle = models.CharField(max_length=300, blank=True, help_text="Standfirst shown under the title (Substack-style)")
    body = models.TextField()
    body_html = models.TextField(blank=True, help_text="Sanitised TipTap HTML (preferred render path)")
    category = models.CharField(max_length=80, blank=True, db_index=True)
    author = models.CharField(max_length=120, blank=True)
    is_published = models.BooleanField(default=False, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    views_count = models.PositiveIntegerField(default=0)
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
    status = models.CharField(max_length=14, choices=[("new", "New"), ("in_progress", "In progress"),
                                                      ("replied", "Replied"), ("handled", "Handled")],
                              default="new", db_index=True)
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                    on_delete=models.SET_NULL, related_name="assigned_enquiries")
    mailbox = models.CharField(max_length=40, default="general", db_index=True)


class InboundEmail(TimeStampedModel):
    message_id = models.CharField(max_length=255, unique=True)
    sender = models.EmailField()
    sender_name = models.CharField(max_length=190, blank=True)
    subject = models.CharField(max_length=255, blank=True)
    body = models.TextField(blank=True)
    received_at = models.DateTimeField(db_index=True)
    status = models.CharField(max_length=14, choices=[("new", "New"), ("in_progress", "In progress"),
                                                      ("replied", "Replied"), ("handled", "Handled")],
                              default="new", db_index=True)
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                    on_delete=models.SET_NULL, related_name="assigned_inbound_emails")
    mailbox = models.CharField(max_length=40, default="general", db_index=True)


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


class HeroSlide(TimeStampedModel):
    """Homepage hero carousel slide — editable text/media/CTA in the portal."""

    page_key = models.CharField(max_length=40, default="home", db_index=True)
    eyebrow = models.CharField(max_length=120, blank=True)
    title = models.CharField(max_length=255)
    text = models.TextField(blank=True)
    image_url = models.URLField(blank=True)
    video_url = models.URLField(blank=True, help_text="Background video (mp4) or embed URL")
    cta_label = models.CharField(max_length=80, blank=True)
    cta_url = models.URLField(blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["sort_order", "id"]


class PageSection(TimeStampedModel):
    """Editable content block on a public page (philosophy, story, FAQ…)."""

    page_key = models.CharField(max_length=40, db_index=True)
    section_key = models.CharField(max_length=80, db_index=True)
    heading = models.CharField(max_length=255, blank=True)
    body = models.TextField(blank=True, help_text="Markdown (headings, lists, **bold**, links)")
    image_url = models.URLField(blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)
    is_draft = models.BooleanField(default=False, help_text="Drafts are editable in the portal but hidden publicly")

    class Meta:
        ordering = ["page_key", "sort_order", "id"]
        unique_together = [("page_key", "section_key")]


class EnquiryMessage(TimeStampedModel):
    """A reply/note in an enquiry or inbound-email thread."""

    enquiry = models.ForeignKey("Enquiry", null=True, blank=True, on_delete=models.CASCADE, related_name="thread_messages")
    inbound_email = models.ForeignKey("InboundEmail", null=True, blank=True, on_delete=models.CASCADE, related_name="thread_messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    body = models.TextField(blank=True)
    attachment = models.FileField(upload_to="enquiries/", blank=True)
    channel = models.CharField(max_length=12, default="email", choices=[("email", "Email reply"), ("sms", "SMS reply"), ("internal", "Internal note")])
    sent_to = models.CharField(max_length=320, blank=True)


class CannedResponse(TimeStampedModel):
    """Saved reply templates staff pick from in the portal inbox."""

    title = models.CharField(max_length=160, unique=True)
    category = models.CharField(max_length=80, blank=True, db_index=True)
    mailbox = models.CharField(max_length=40, default="general", db_index=True)
    subject = models.CharField(max_length=255, blank=True)
    body = models.TextField()
    is_active = models.BooleanField(default=True, db_index=True)


class ArticleLike(TimeStampedModel):
    article = models.ForeignKey(Article, on_delete=models.CASCADE, related_name="likes")
    visitor_key = models.CharField(max_length=80, db_index=True, help_text="Stable per-device ID from the tracker (no raw identity)")

    class Meta:
        unique_together = [("article", "visitor_key")]


class ArticleComment(TimeStampedModel):
    article = models.ForeignKey(Article, on_delete=models.CASCADE, related_name="comments")
    author_name = models.CharField(max_length=120)
    email = models.EmailField(blank=True)
    body = models.TextField()
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="replies")
    author_user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    is_published = models.BooleanField(default=True, db_index=True)
