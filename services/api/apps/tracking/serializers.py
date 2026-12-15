from rest_framework import serializers

from .models import TrackingEvent


class TrackingEventInSerializer(serializers.Serializer):
    visitor_id = serializers.CharField(max_length=64)
    session_id = serializers.CharField(max_length=64)
    event_type = serializers.CharField(max_length=60)
    path = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    referrer = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    utm_source = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    utm_medium = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    utm_campaign = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    device_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    consent = serializers.BooleanField(required=False, default=False)
    metadata = serializers.JSONField(required=False, default=dict)


class TrackingEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrackingEvent
        fields = ["id", "visitor_id", "session_id", "device_id", "is_visit_start", "event_type", "path", "referrer",
                  "utm_source", "utm_medium", "utm_campaign", "device", "consent",
                  "metadata", "created_at"]
