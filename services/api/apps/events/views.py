"""Events service API: event catalogue, staff attendee management and
check-in, Google Forms RSVP sync receiver, self-service cancellation."""
from django.conf import settings
from django.http import HttpResponse
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import Attendee, Event, EventMedia
from .serializers import AttendeeSerializer, EventMediaSerializer, EventSerializer, RsvpSerializer


class EventViewSet(viewsets.ModelViewSet):
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    lookup_value_regex = r"[^/]+"

    def get_object(self):
        from django.shortcuts import get_object_or_404
        key = self.kwargs.get("pk", "")
        if str(key).isdigit():
            obj = get_object_or_404(self.get_queryset(), pk=key)
        else:
            obj = get_object_or_404(self.get_queryset(), slug=key)
        self.check_object_permissions(self.request, obj)
        return obj
    serializer_class = EventSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    filterset_fields = ["slug"]

    def get_queryset(self):
        qs = Event.objects.order_by("starts_at")
        if not (self.request.user and self.request.user.is_staff and self.request.query_params.get("include_archived") == "1"):
            qs = qs.filter(is_archived=False)
        return qs

    @action(detail=True, methods=["post"], permission_classes=[permissions.AllowAny], throttle_classes=[])
    def rsvp(self, request, pk=None):
        """Website RSVP (multi-step popup): free = instant ticket; paid = STK Push."""
        from apps.payments.daraja import DarajaError
        event = self.get_object()
        serializer = RsvpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            attendee, payment = services.create_rsvp(event, **serializer.validated_data)
        except (ValueError, DarajaError) as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        body = {
            "success": True,
            "status": attendee.status,
            "ticket_code": attendee.ticket_code,
            "tracking_id": attendee.tracking_id,
            "google_calendar_url": services.google_calendar_url(event),
            "amount_ksh": payment.amount_ksh if payment else 0,
            "checkout_id": payment.checkout_id if payment else None,
            "reference": payment.reference if payment else None,
        }
        return Response(body, status=201 if payment is None else 202)

    @action(detail=True, methods=["get"])
    def calendar(self, request, pk=None):
        event = self.get_object()
        return HttpResponse(services.event_ics(event), content_type="text/calendar")

    @action(detail=True, methods=["get", "post", "delete"], url_path=r"media(?:/(?P<media_id>[0-9]+))?")
    def media(self, request, pk=None, media_id=None):
        """Gallery media for an event: list publicly; staff upload/link/remove."""
        event = self.get_object()
        if request.method == "GET":
            return Response(EventMediaSerializer(event.media_items.all(), many=True, context={"request": request}).data)
        if not (request.user and request.user.is_staff):
            return Response({"message": "Staff only."}, status=403)
        if request.method == "DELETE":
            deleted, _ = event.media_items.filter(id=media_id).delete()
            return Response({"success": bool(deleted)})
        serializer = EventMediaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(event=event)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AttendeeViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Attendee.objects.order_by("id")
    serializer_class = AttendeeSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["event", "checked_in"]
    search_fields = ["name", "email", "phone", "ticket_code"]

    @action(detail=False, methods=["post"])
    def check_in(self, request):
        code = str(request.data.get("ticket_code", "")).strip()
        attendee = Attendee.objects.filter(ticket_code=code).first()
        if attendee is None:
            return Response({"success": False, "message": "Unknown ticket."}, status=404)
        attendee.checked_in = True
        attendee.save(update_fields=["checked_in", "updated_at"])
        return Response({"success": True, "name": attendee.name, "event": attendee.event.title})


class GoogleSyncView(APIView):
    """Receives rows POSTed by the Google Sheet Apps Script (shared secret)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def post(self, request):
        expected = settings.GOOGLE_SYNC_SECRET
        provided = request.headers.get("X-AIK-Sync-Secret", "") or request.query_params.get("secret", "")
        if not expected or provided != expected:
            return Response({"success": False, "message": "Forbidden"}, status=403)
        payload = request.data if isinstance(request.data, dict) else {}
        rows = payload.get("rows") if isinstance(payload.get("rows"), list) else [payload]
        event_id = payload.get("event_id") or request.query_params.get("event_id")
        try:
            event = Event.objects.get(id=event_id)
        except (Event.DoesNotExist, ValueError, TypeError):
            return Response({"success": False, "message": "event_id required / not found."}, status=422)
        results = []
        for row in rows:
            if not isinstance(row, dict):
                continue
            try:
                attendee, is_new = services.sync_rsvp(event, row)
                results.append({"ok": True, "is_new": is_new, "ticket_code": attendee.ticket_code,
                                "name": attendee.name})
            except ValueError as exc:
                results.append({"ok": False, "message": str(exc)})
        return Response({"success": True, "results": results}, status=status.HTTP_200_OK)


class CancelAttendeeView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def post(self, request):
        try:
            attendee = services.cancel_attendee(
                str(request.data.get("ticket_code", "")),
                str(request.data.get("phone", "")), str(request.data.get("email", "")))
        except ValueError as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({"success": True, "status": attendee.status})


class AttendeeExportView(APIView):
    """Staff CSV of attendees, optionally ?event=<id>."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        import csv, io
        from django.http import HttpResponse
        qs = Attendee.objects.select_related("event").order_by("event_id", "id")
        event_id = request.query_params.get("event")
        if event_id:
            qs = qs.filter(event_id=event_id)
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow(["event", "name", "email", "phone", "guests", "ticket_code", "status", "checked_in"])
        for a in qs:
            w.writerow([a.event.title, a.name, a.email, a.phone, a.guests, a.ticket_code, a.status, a.checked_in])
        resp = HttpResponse(out.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="aik-attendees.csv"'
        return resp


class RefreshRecurringView(APIView):
    """Staff: roll the two recurring meetings forward (also automatic via command)."""

    permission_classes = [permissions.IsAdminUser]

    def post(self, request):
        result = services.ensure_recurring_templates()
        return Response({"success": True, **result})
