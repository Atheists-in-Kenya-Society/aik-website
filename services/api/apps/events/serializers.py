from rest_framework import serializers

from .models import Attendee, Event


class EventSerializer(serializers.ModelSerializer):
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

    class Meta:
        model = Event
        fields = ["id", "title", "slug", "starts_at", "venue", "description",
                  "google_form_url", "capacity", "attendees_count", "confirmed_count",
                  "waitlisted_count", "spots_left", "analytics_tracking_id", "is_archived",
                  "recurrence", "is_template", "next_occurrence_at", "current_tracking_id"]


class AttendeeSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)

    class Meta:
        model = Attendee
        fields = ["id", "event", "event_title", "name", "email", "phone", "guests",
                  "ticket_code", "checked_in", "status", "tracking_id", "occurrence_at",
                  "source", "created_at"]
