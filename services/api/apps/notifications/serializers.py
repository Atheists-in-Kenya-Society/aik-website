from rest_framework import serializers

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "channel", "recipient", "subject", "body", "status",
                  "provider_ref", "related_ref", "created_at"]
