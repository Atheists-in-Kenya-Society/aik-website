"""First-party, consented visitor events. Raw IPs are never stored:
only a daily-salted hash (rotates daily, so hashes cannot be linked
across days) plus a coarse device class."""
from apps.core.models import TimeStampedModel
from django.db import models


class TrackingEvent(TimeStampedModel):
    visitor_id = models.CharField(max_length=64, db_index=True, help_text="Per-device visitor ID (post-consent)")
    session_id = models.CharField(max_length=64, db_index=True)
    device_id = models.CharField(max_length=64, blank=True, db_index=True,
                                 help_text="Stable per-device ID — the unit for unique-device counting")
    is_visit_start = models.BooleanField(default=False, db_index=True,
                                         help_text="True on the first event of a session (= one visit)")
    event_type = models.CharField(max_length=60, db_index=True,
                                  help_text="page_view, cta_click, join_submit, donate_paid, petition_sign, media_play, …")
    path = models.CharField(max_length=300, blank=True, db_index=True)
    referrer = models.URLField(max_length=500, blank=True)
    utm_source = models.CharField(max_length=80, blank=True, db_index=True)
    utm_medium = models.CharField(max_length=80, blank=True)
    utm_campaign = models.CharField(max_length=80, blank=True, db_index=True)
    device = models.CharField(max_length=10, blank=True, choices=[("mobile", "Mobile"), ("desktop", "Desktop"), ("bot", "Bot")])
    ip_hash = models.CharField(max_length=64, blank=True)
    consent = models.BooleanField(default=False)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-id"]
        indexes = [models.Index(fields=["event_type", "created_at"])]

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.event_type} {self.path} @{self.created_at:%Y-%m-%d %H:%M}"
