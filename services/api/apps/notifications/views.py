"""Notifications service API: staff view of the SMS/email outbox,
manual dispatch, and provider configuration status."""
from rest_framework import permissions, viewsets
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response

from . import services
from .models import Notification, NotificationTemplate
from .serializers import NotificationSerializer, NotificationTemplateSerializer


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    """Staff-only outbox view + manual dispatch of queued messages."""

    queryset = Notification.objects.order_by("-id")
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["channel", "status"]

    @action(detail=True, methods=["post"])
    def retry(self, request, pk=None):
        """Re-queue a failed/logged message and attempt delivery again."""
        n = self.get_object()
        n.status = Notification.Status.QUEUED
        n.save(update_fields=["status", "updated_at"])
        n = services.dispatch(n)
        return Response({"success": True, "id": n.id, "status": n.status})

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


class NotificationTemplateViewSet(viewsets.ModelViewSet):
    """Staff message templates: edit, preview-render and test-send."""

    queryset = NotificationTemplate.objects.order_by("channel", "name")
    serializer_class = NotificationTemplateSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["channel", "is_active"]

    @action(detail=True, methods=["post"])
    def test_send(self, request, pk=None):
        from apps.core.permissions import require_action
        denied = require_action(request, "notifications", "send")
        if denied: return denied
        tpl = self.get_object()
        recipient = str(request.data.get("recipient", "")).strip()
        if not recipient:
            return Response({"message": "recipient is required."}, status=400)
        context = request.data.get("context") if isinstance(request.data.get("context"), dict) else {"name": "Tester"}
        campaign = str(request.data.get("campaign", ""))
        if tpl.channel == Notification.Channel.SMS:
            n = services.queue_sms(recipient, template_key=tpl.key, context=context, related_ref="template-test", campaign=campaign)
        else:
            n = services.queue_email(recipient, template_key=tpl.key, context=context, related_ref="template-test", campaign=campaign)
        return Response({"success": True, "id": n.id, "status": n.status})


class NotificationStatsView(APIView):
    """Staff: delivery analytics charts data (channel/status/template)."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        return Response(services.notification_stats(days=days))


class ProviderTestView(APIView):
    """Staff: send a live test through a configured provider."""

    permission_classes = [permissions.IsAdminUser]

    def post(self, request, kind):
        from apps.core.permissions import require_action
        denied = require_action(request, "notifications", "send")
        if denied: return denied
        user = request.user
        if kind == "email":
            n = services.queue_email(user.email or "", "AIK provider test",
                                     "This is a test email from the AIK staff portal settings.\n",
                                     related_ref="provider-test")
            return Response({"success": True, "kind": kind, "status": n.status, "id": n.id})
        if kind == "sms":
            phone = str(request.data.get("phone", "")).strip()
            if not phone:
                return Response({"message": "phone is required for an SMS test."}, status=400)
            from apps.core.phones import normalize_ke_phone
            phone = normalize_ke_phone(phone) or phone
            n = services.queue_sms(phone, "AIK provider test: SMS delivery is working.\n", related_ref="provider-test")
            return Response({"success": True, "kind": kind, "status": n.status, "id": n.id})
        if kind == "daraja":
            from django.conf import settings as dj_settings
            if not dj_settings.DARAJA.get("consumer_key"):
                return Response({"success": False, "message": "Daraja credentials are not configured."}, status=503)
            try:
                from apps.payments.daraja import get_client
                token = get_client().access_token()
                return Response({"success": True, "kind": kind, "status": "ok", "token_prefix": token[:6]})
            except Exception as exc:
                return Response({"success": False, "kind": kind, "message": str(exc)[:300]}, status=502)
        if kind == "cloudinary":
            from django.conf import settings as dj_settings
            if not dj_settings.CLOUDINARY_CLOUD_NAME:
                return Response({"success": False, "message": "Cloudinary is not configured (local uploads in use)."}, status=503)
            return Response({"success": True, "kind": kind, "cloud": dj_settings.CLOUDINARY_CLOUD_NAME})
        return Response({"message": "Unknown provider kind."}, status=404)
