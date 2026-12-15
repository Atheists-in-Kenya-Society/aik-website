"""Petitions service API: public catalogue + strong-verification signing,
staff management, masked signature lists and restricted exports."""
from rest_framework import permissions, status, viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.core.models import audit
from apps.core.permissions import staff_role
from . import services
from .models import Petition, PetitionAttachment, PetitionUpdate, Signature
from .serializers import (OtpRequestSerializer, PetitionAttachmentSerializer, PetitionUpdateSerializer,
                          PetitionSerializer, SignSerializer, SignatureSerializer)

PetitionOfficerWrite = staff_role("Petitions Officer", "AIK Super Admin")


class PublicThrottle(AnonRateThrottle):
    scope = "public_write"


class PetitionViewSet(viewsets.ModelViewSet):
    serializer_class = PetitionSerializer
    lookup_field = "slug"
    filterset_fields = ["status"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [PetitionOfficerWrite()]

    def get_queryset(self):
        qs = Petition.objects.order_by("-created_at")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.exclude(status=Petition.Status.DRAFT)

    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @action(detail=True, methods=["get", "post", "delete"], url_path=r"attachments(?:/(?P<attachment_id>[0-9]+))?")
    def attachments(self, request, slug=None, attachment_id=None):
        """List petition supporting files/links; staff (Petitions Officer) can
        add (upload or URL) and remove them."""
        petition = self.get_object()
        if request.method == "GET":
            data = PetitionAttachmentSerializer(petition.attachments.all(), many=True, context={"request": request}).data
            return Response(data)
        if not services_user_is_officer(request.user):
            return Response({"success": False, "message": "Petitions Officers only."}, status=403)
        if request.method == "DELETE":
            deleted, _ = petition.attachments.filter(id=attachment_id).delete()
            return Response({"success": bool(deleted)})
        serializer = PetitionAttachmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(petition=petition)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get", "post"], url_path="updates")
    def updates(self, request, slug=None):
        """Public timeline (GET) + staff progress posts (POST, optionally
        notifying verified signers who opted into communications)."""
        petition = self.get_object()
        if request.method == "GET":
            return Response(PetitionUpdateSerializer(petition.updates.all(), many=True).data)
        if not services_user_is_officer(request.user):
            return Response({"message": "Petitions Officers only."}, status=403)
        serializer = PetitionUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        update = serializer.save(petition=petition)
        notified = 0
        if str(request.data.get("notify_signers", "")).lower() in ("1", "true", "yes"):
            from apps.notifications import services as notify
            for sig in petition.signatures.filter(status="verified").exclude(email=""):
                if sig.consent_comms:
                    notify.queue_email(sig.email, f"Update: {petition.title}",
                                       f"{update.title}\n\n{update.body}\n", related_ref=f"petition-update:{petition.slug}")
                    notified += 1
        audit(request.user, "petition_update_posted", petition.slug)
        return Response({**PetitionUpdateSerializer(update).data, "notified": notified}, status=201)

    def perform_update(self, serializer):
        was_live = serializer.instance.status == Petition.Status.LIVE
        serializer.save()
        if not was_live and serializer.instance.status == Petition.Status.LIVE:
            services.notify_petition_launch(serializer.instance)


class RequestOtpView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicThrottle]

    def post(self, request):
        s = OtpRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            services.request_otp(s.validated_data["contact_type"], s.validated_data["contact_value"])
        except ValueError as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({"success": True, "message": "Code sent. It expires in 10 minutes."},
                        status=status.HTTP_201_CREATED)


class SignView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicThrottle]

    def post(self, request, slug):
        petition = Petition.objects.filter(slug=slug).first()
        if petition is None:
            return Response({"success": False, "message": "Petition not found."}, status=404)
        s = SignSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        is_member = bool(request.user and request.user.is_authenticated)
        try:
            signature, token = services.sign_petition(
                petition, is_member=is_member,
                **{k: v for k, v in s.validated_data.items()})
        except ValueError as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({
            "success": True,
            "message": "Asante — your signature has been recorded.",
            "signature_count": petition.live_signature_count,
            "withdraw_token": token,  # shown once; store it to withdraw later
        }, status=status.HTTP_201_CREATED)


class WithdrawView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicThrottle]

    def post(self, request, slug):
        petition = Petition.objects.filter(slug=slug).first()
        if petition is None:
            return Response({"success": False, "message": "Petition not found."}, status=404)
        try:
            services.withdraw_signature(petition, str(request.data.get("withdraw_token", "")))
        except ValueError as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({"success": True, "message": "Your signature has been withdrawn."})


class SignatureListView(viewsets.ReadOnlyModelViewSet):
    queryset = Signature.objects.select_related("petition").order_by("-id")
    serializer_class = SignatureSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["petition", "status", "county"]

    @action(detail=False, methods=["get"])
    def export(self, request):
        """Masked CSV by default. ?full=1 (superuser + ?reason=) includes
        contacts; every export is audited."""
        from apps.core.permissions import require_action
        denied = require_action(request, "petitions", "export")
        if denied: return denied
        import csv, io
        from django.http import HttpResponse
        full = request.query_params.get("full") == "1" and request.user.is_superuser
        reason = request.query_params.get("reason", "")
        if request.query_params.get("full") == "1" and not full:
            return Response({"success": False, "message": "Full exports need a superuser."}, status=403)
        if full and not reason:
            return Response({"success": False, "message": "Give ?reason= for a full export (audited)."}, status=422)
        out = io.StringIO()
        w = csv.writer(out)
        header = ["petition", "full_name", "id_last4", "county", "constituency", "status", "signed_at"]
        if full:
            header += ["phone", "email"]
        w.writerow(header)
        qs = Signature.objects.select_related("petition").order_by("petition_id", "id")
        petition_id = request.query_params.get("petition")
        if petition_id:
            qs = qs.filter(petition_id=petition_id)
        for sig in qs:
            row = [sig.petition.slug, sig.full_name, sig.id_last4, sig.county,
                   sig.constituency, sig.status, sig.created_at.isoformat()]
            if full:
                row += [sig.phone, sig.email]
            w.writerow(row)
        audit(request.user, "petition_signatures_export_full" if full else "petition_signatures_export_masked", reason)
        resp = HttpResponse(out.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="aik-signatures.csv"'
        return resp


def services_user_is_officer(user) -> bool:
    from apps.core.permissions import user_has_role
    return user_has_role(user, "Petitions Officer", "AIK Super Admin")


class ImportPetitionsView(APIView):
    """Staff: import petitions from CSV/JSON/TXT/DOCX (preview with ?preview=1)."""

    permission_classes = [PetitionOfficerWrite]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"message": "Attach a CSV, JSON, TXT or DOCX file."}, status=400)
        try:
            rows = services.parse_import_file(upload)
        except Exception as exc:
            return Response({"message": f"Could not parse that file: {exc}"}, status=422)
        preview = request.query_params.get("preview") == "1" or str(request.data.get("preview", "")).lower() in ("1", "true")
        if preview:
            annotated = [{**r, "errors": services.validate_import_row(r)} for r in rows]
            return Response({"preview": True, "rows": annotated,
                             "valid": sum(1 for r in annotated if not r["errors"]),
                             "total": len(annotated)})
        result = services.import_petitions(rows)
        audit(request.user, "petitions_imported", f"{len(result['created'])} created")
        return Response({"success": True, **result}, status=status.HTTP_201_CREATED)


class PetitionAnalyticsView(APIView):
    """Staff: per-petition signature trend + breakdowns for charts."""

    permission_classes = [PetitionOfficerWrite]

    def get(self, request, slug):
        petition = Petition.objects.filter(slug=slug).first()
        if petition is None:
            return Response({"message": "Petition not found."}, status=404)
        from datetime import timedelta
        from django.db.models import Count
        from django.utils import timezone
        days = 30
        start = timezone.localdate() - timedelta(days=days - 1)
        rows = (petition.signatures.filter(status="verified", created_at__date__gte=start)
                .values("created_at__date").annotate(n=Count("id")).order_by("created_at__date"))
        by_day = {r["created_at__date"].isoformat(): r["n"] for r in rows}
        labels = [(start + timedelta(days=i)).isoformat() for i in range(days)]
        return Response({
            "petition": petition.slug,
            "total_verified": petition.live_signature_count,
            "goal": petition.goal_count,
            "progress_pct": round(100 * petition.live_signature_count / petition.goal_count, 1) if petition.goal_count else None,
            "daily": {"labels": labels, "counts": [by_day.get(d, 0) for d in labels]},
            "by_county": list(petition.signatures.filter(status="verified").exclude(county="")
                              .values("county").annotate(n=Count("id")).order_by("-n")[:10]),
            "by_status": {s: petition.signatures.filter(status=s).count()
                          for s in ("verified", "withdrawn")},
        })
