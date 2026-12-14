from django.contrib import admin
from .models import Attendee, Event

@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("title", "starts_at", "venue", "capacity")

@admin.register(Attendee)
class AttendeeAdmin(admin.ModelAdmin):
    list_display = ("name", "event", "ticket_code", "checked_in")
    search_fields = ("name", "email", "phone", "ticket_code")
