"""Notifications service API: staff view of the SMS/email outbox,
manual dispatch, and provider configuration status."""
from rest_framework import permissions, viewsets
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response

from . import services
from .models import Notification
from .serializers import NotificationSerializer


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    """Staff-only outbox view + manual dispatch of queued messages."""

    queryset = Notification.objects.order_by("-id")
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["channel", "status"]

    @action(detail=False, methods=["post"])
    def dispatch_pending(self, request):
        return Response({"success": True, "counts": services.dispatch_pending()})


class ProviderStatusView(APIView):
    """Describes which outbound providers are configured (staff only)."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        from django.conf import settings
        from . import providers
        return Response({
            "email_backend": settings.EMAIL_BACKEND,
            "default_from_email": settings.DEFAULT_FROM_EMAIL,
            "sms_provider": settings.SMS_PROVIDER or "none configured (SMS recorded as logged)",
            "sms_sender_id": settings.SMS_SENDER_ID,
            "sms_available": "sms" in providers.PROVIDERS,
            "google_oauth_configured": bool(getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")),
            "inbound_email_configured": bool(getattr(settings, "INBOUND_EMAIL_WEBHOOK_SECRET", "")),
        })
