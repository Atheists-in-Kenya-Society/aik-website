"""Media library: books, podcasts, playlists, masterclasses, courses,
conference recordings, programmes and articles AIK creates or endorses.
Hybrid hosting — external embed/link by default, uploads for AIK-owned files."""
from django.db import models

from apps.core.models import TimeStampedModel


class MediaItem(TimeStampedModel):
    class Kind(models.TextChoices):
        BOOK = "book"
        PODCAST = "podcast"
        PLAYLIST = "playlist"
        MASTERCLASS = "masterclass"
        COURSE = "course"
        RECORDING = "conference_recording"
        PROGRAMME = "programme"
        ARTICLE = "article"
        VIDEO = "video"
        AUDIO = "audio"
        DOCUMENT = "document"

    class Origin(models.TextChoices):
        CREATED = "created"
        ENDORSED = "endorsed"

    class Access(models.TextChoices):
        PUBLIC = "public"
        MEMBERS = "members"

    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True, db_index=True)
    kind = models.CharField(max_length=20, choices=Kind.choices, db_index=True)
    origin = models.CharField(max_length=12, choices=Origin.choices, default=Origin.ENDORSED, db_index=True,
                              help_text="created = made by AIK; endorsed = recommended third-party content")
    creator = models.CharField(max_length=190, blank=True)
    description = models.TextField(blank=True)
    external_url = models.URLField(blank=True, help_text="Watch/listen/read at the source (YouTube, Spotify, publisher…)")
    embed_url = models.URLField(blank=True, help_text="Embed player URL when different from external_url")
    file = models.FileField(upload_to="media-library/", blank=True,
                            help_text="AIK-owned uploads (hybrid hosting)")
    cloudinary_public_id = models.CharField(max_length=200, blank=True)
    cloudinary_url = models.URLField(blank=True)
    image_url = models.URLField(blank=True)
    transcript = models.TextField(blank=True)
    duration_minutes = models.PositiveIntegerField(null=True, blank=True)
    published_date = models.DateField(null=True, blank=True)
    series = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="episodes",
                               help_text="Parent playlist/series/course this item belongs to")
    topics = models.JSONField(default=list, blank=True)
    featured = models.BooleanField(default=False, db_index=True)
    access = models.CharField(max_length=10, choices=Access.choices, default=Access.PUBLIC, db_index=True)
    is_published = models.BooleanField(default=False, db_index=True)
    plays_count = models.PositiveIntegerField(default=0)

    def __str__(self):  # pragma: no cover - trivial
        return f"[{self.kind}] {self.title}"
