"""Staff team chat: one team channel + direct messages. Staff-only."""
from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class ChatMessage(TimeStampedModel):
    class Kind(models.TextChoices):
        TEAM = "team"
        DM = "dm"

    kind = models.CharField(max_length=6, choices=Kind.choices, default=Kind.TEAM, db_index=True)
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="chat_messages_sent")
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                                  related_name="chat_messages_received",
                                  help_text="DM target (null for team channel)")
    body = models.TextField()
    attachment_url = models.URLField(blank=True)
    attachment_name = models.CharField(max_length=200, blank=True)
    attachment_file = models.FileField(upload_to="chat/", blank=True)
    reply_to = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="replies")
    forwarded_from = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL,
                                       related_name="forwards")

    class Meta:
        ordering = ["id"]


class ChatReadReceipt(TimeStampedModel):
    message = models.ForeignKey(ChatMessage, on_delete=models.CASCADE, related_name="read_receipts")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="chat_reads")
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("message", "user")]
