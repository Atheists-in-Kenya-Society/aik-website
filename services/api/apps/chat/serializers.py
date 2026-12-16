from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import ChatMessage

User = get_user_model()


class StaffUserMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name"]


class ChatMessageSerializer(serializers.ModelSerializer):
    sender = StaffUserMiniSerializer(read_only=True)
    reply_to_data = serializers.SerializerMethodField()
    read_by = serializers.SerializerMethodField()
    is_forwarded = serializers.SerializerMethodField()
    attachment_size = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = ["id", "kind", "sender", "recipient", "body", "attachment_url", "attachment_file",
                  "attachment_name", "attachment_size", "reply_to", "reply_to_data", "forwarded_from", "is_forwarded",
                  "read_by", "created_at"]

    def get_reply_to_data(self, obj):
        if obj.reply_to_id is None:
            return None
        parent = obj.reply_to
        return {
            "id": parent.id,
            "sender_name": parent.sender.username if parent.sender else "",
            "body": (parent.body or "")[:140],
            "attachment_name": parent.attachment_name or "",
        }

    def get_read_by(self, obj):
        return list(obj.read_receipts.exclude(user=obj.sender).values_list("user__username", flat=True))[:10]

    def get_attachment_size(self, obj):
        try:
            return obj.attachment_file.size if obj.attachment_file else 0
        except Exception:
            return 0

    def get_is_forwarded(self, obj):
        return obj.forwarded_from_id is not None
