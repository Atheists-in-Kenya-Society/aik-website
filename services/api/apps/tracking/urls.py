from django.urls import path

from .views import IngestView, TrackingEventListView, VisitorStatsView

urlpatterns = [
    path("events/", IngestView.as_view(), name="tracking-ingest"),
    path("events/list/", TrackingEventListView.as_view(), name="tracking-list"),
    path("stats/", VisitorStatsView.as_view(), name="tracking-stats"),
]
