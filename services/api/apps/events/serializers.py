from rest_framework import serializers

from .models import Attendee, Event, EventMedia


class EventMediaSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = EventMedia
        fields = ["id", "kind", "title", "file", "file_url", "external_url", "sort_order"]

    def get_file_url(self, obj):
        return obj.file.url if obj.file else None


class EventSerializer(serializers.ModelSerializer):
    media_items = EventMediaSerializer(many=True, read_only=True)
    attendees_count = serializers.IntegerField(source="attendees.count", read_only=True)
    confirmed_count = serializers.SerializerMethodField()
    waitlisted_count = serializers.SerializerMethodField()
    spots_left = serializers.SerializerMethodField()

    def get_confirmed_count(self, obj):
        return obj.attendees.filter(status="confirmed").count()

    def get_waitlisted_count(self, obj):
        return obj.attendees.filter(status="waitlisted").count()

    def get_spots_left(self, obj):
        if not obj.capacity:
            return None
        taken = obj.attendees.filter(status="confirmed").count()
        return max(0, obj.capacity - taken)

    def validate(self, attrs):
        fmt = attrs.get("format", getattr(self.instance, "format", Event.Format.PHYSICAL))
        online_url = attrs.get("online_url", getattr(self.instance, "online_url", "") or "")
        venue = attrs.get("venue", getattr(self.instance, "venue", "") or "")
        if fmt == Event.Format.ONLINE and not str(online_url).strip():
            raise serializers.ValidationError({"online_url": "Online events must have a joining link."})
        if fmt == Event.Format.PHYSICAL and not str(venue).strip():
            raise serializers.ValidationError({"venue": "Physical events must have a venue."})
        return attrs

    class Meta:
        model = Event
        fields = ["id", "title", "slug", "starts_at", "format", "venue", "online_url", "description", "price_ksh",
                  "google_form_url", "capacity", "attendees_count", "confirmed_count",
                  "waitlisted_count", "spots_left", "analytics_tracking_id", "is_archived", "media_items",
                  "recurrence", "is_template", "next_occurrence_at", "current_tracking_id"]


class AttendeeSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)
    event_starts_at = serializers.DateTimeField(source="event.starts_at", read_only=True)
    event_venue = serializers.CharField(source="event.venue", read_only=True)
    google_calendar_url = serializers.SerializerMethodField()

    def get_google_calendar_url(self, obj):
        from . import services
        return services.google_calendar_url(obj.event)

    class Meta:
        model = Attendee
        fields = ["id", "event", "event_title", "name", "email", "phone", "guests",
                  "ticket_code", "checked_in", "status", "tracking_id", "occurrence_at",
                  "notes", "event_starts_at", "event_venue", "google_calendar_url",
                  "source", "created_at"]




class RsvpSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=190, min_length=2)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    guests = serializers.IntegerField(min_value=0, max_value=10, default=0)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_phone(self, value):
        if not value:
            return ""
        from apps.core.phones import normalize_ke_phone
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone
