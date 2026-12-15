from apps.core.models import TimeStampedModel
from django.db import models
import uuid


class Event(TimeStampedModel):
    title = models.CharField(max_length=190)
    slug = models.SlugField(max_length=190, unique=True)
    starts_at = models.DateTimeField(db_index=True)
    venue = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    google_form_url = models.URLField(blank=True, help_text="Public RSVP form (synced back into this service)")
    capacity = models.PositiveIntegerField(default=0, help_text="0 = unlimited")
    class Recurrence(models.TextChoices):
        NONE = "none"
        WEEKLY = "weekly"
        FORTNIGHTLY = "fortnightly"

    recurrence = models.CharField(max_length=12, choices=Recurrence.choices, default=Recurrence.NONE, db_index=True)
    is_template = models.BooleanField(default=False, db_index=True,
                                      help_text="One of the two standing recurring meetings — updated in place each edition")
    next_occurrence_at = models.DateTimeField(null=True, blank=True)
    current_tracking_id = models.CharField(max_length=40, blank=True, db_index=True,
                                           help_text="Renewed for every edition; stamped onto RSVPs for analytics")
    analytics_tracking_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    is_archived = models.BooleanField(default=False, db_index=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.title} @ {self.starts_at:%Y-%m-%d %H:%M}"


class Attendee(TimeStampedModel):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="attendees")
    # Stable identity for Google Forms re-submissions (same person + event).
    dedupe_key = models.CharField(max_length=64)
    name = models.CharField(max_length=190)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    guests = models.PositiveIntegerField(default=0)
    class Status(models.TextChoices):
        CONFIRMED = "confirmed"
        WAITLISTED = "waitlisted"
        CANCELLED = "cancelled"

    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CONFIRMED, db_index=True)
    tracking_id = models.CharField(max_length=40, blank=True, db_index=True,
                                   help_text="Event edition tracking ID at RSVP time")
    occurrence_at = models.DateTimeField(null=True, blank=True)
    ticket_code = models.CharField(max_length=20, unique=True)
    checked_in = models.BooleanField(default=False)
    reminder_t24_sent = models.BooleanField(default=False)
    reminder_t2_sent = models.BooleanField(default=False)
    source = models.CharField(max_length=30, default="google_forms")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["event", "dedupe_key"], name="unique_attendee_per_event")]

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.name} → {self.event.title} ({self.ticket_code})"
