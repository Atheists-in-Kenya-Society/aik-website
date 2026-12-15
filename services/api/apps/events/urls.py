from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (AttendeeExportView, AttendeeViewSet, CancelAttendeeView, EventViewSet,
                    GoogleSyncView, RefreshRecurringView)

router = DefaultRouter()
router.register("events", EventViewSet, basename="event")
router.register("attendees", AttendeeViewSet, basename="attendee")

urlpatterns = [
    path("google-sync/", GoogleSyncView.as_view(), name="google-sync"),
    path("attendees/cancel/", CancelAttendeeView.as_view(), name="attendee-cancel"),
    path("refresh-recurring/", RefreshRecurringView.as_view(), name="refresh-recurring"),
    path("attendees/export/", AttendeeExportView.as_view(), name="attendee-export"),
    path("", include(router.urls)),
]
