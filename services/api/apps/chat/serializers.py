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

    class Meta:
        model = ChatMessage
        fields = ["id", "kind", "sender", "recipient", "body", "attachment_url", "attachment_file",
                  "attachment_name", "created_at"]
