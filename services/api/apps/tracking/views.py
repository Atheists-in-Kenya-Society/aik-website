"""Tracking service API: consented event ingestion + staff visitor analytics."""
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from . import services
from .models import TrackingEvent
from .serializers import TrackingEventInSerializer, TrackingEventSerializer


class TrackingThrottle(AnonRateThrottle):
    scope = "tracking"


class IngestView(APIView):
    """Batch ingestion from the web beacon. Bots and malformed rows are dropped."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [TrackingThrottle]

    def post(self, request):
        payload = request.data if isinstance(request.data, dict) else {}
        raw_events = payload.get("events") if isinstance(payload.get("events"), list) else []
        if not raw_events or len(raw_events) > 20:
            return Response({"success": False, "message": "Send 1–20 events per batch."}, status=400)
        valid = []
        for e in raw_events:
            s = TrackingEventInSerializer(data=e if isinstance(e, dict) else {})
            if s.is_valid():
                valid.append(s.validated_data)
        result = services.ingest(valid, request)
        return Response({"success": True, **result}, status=status.HTTP_202_ACCEPTED)


class VisitorStatsView(APIView):
    """Staff: unique visitors/sessions, top pages/referrers/campaigns, funnels."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        return Response(services.visitor_stats(days=days))


class TrackingEventListView(generics.ListAPIView):
    queryset = TrackingEvent.objects.all()
    serializer_class = TrackingEventSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["event_type", "device", "utm_campaign", "path"]
    search_fields = ["visitor_id", "session_id", "path"]
