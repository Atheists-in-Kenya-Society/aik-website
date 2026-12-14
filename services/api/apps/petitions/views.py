"""Petitions service API: public catalogue + strong-verification signing,
staff management, masked signature lists and restricted exports."""
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.core.models import audit
from apps.core.permissions import staff_role
from . import services
from .models import Petition, Signature
from .serializers import OtpRequestSerializer, PetitionSerializer, SignSerializer, SignatureSerializer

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
