from rest_framework import serializers

from .models import Notification, NotificationTemplate


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "channel", "recipient", "subject", "body", "status",
                  "provider_ref", "related_ref", "template_key", "campaign", "created_at"]


class NotificationTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationTemplate
        fields = ["id", "key", "name", "channel", "subject", "body", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]
