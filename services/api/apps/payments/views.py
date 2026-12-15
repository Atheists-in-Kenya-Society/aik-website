"""Payments service API: Daraja STK Push initiation (donations), callback
receiver, payment-status polling/refresh, and the staff ledger."""
import json

from django.conf import settings
from django.http import HttpResponse
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from . import services
from .daraja import DarajaError
from .models import Expense, Fund, Payment, Pledge, SponsorshipCase
from .serializers import (DonationSerializer, ExpenseSerializer, FundSerializer,
                          PaymentSerializer, PledgeSerializer, SponsorshipCaseSerializer)


class PublicWriteThrottle(AnonRateThrottle):
    scope = "public_write"


class DarajaCallbackView(APIView):
    """Safaricom posts here. Daraja cannot send auth headers, so an optional
    shared ?aik_key= (set in the Daraja portal callback URL) is supported."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def post(self, request):
        key = settings.DARAJA["callback_key"]
        if key and request.query_params.get("aik_key") != key:
            return Response({"ResultCode": 1, "ResultDesc": "Forbidden"}, status=403)
        try:
            payload = json.loads(request.body.decode() or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            return Response({"ResultCode": 1, "ResultDesc": "Bad payload"}, status=400)
        services.handle_callback(payload)
        return Response({"ResultCode": 0, "ResultDesc": "Accepted"})


class PaymentStatusView(APIView):
    """Poll-by-checkout-id for the frontend (checkout IDs are unguessable)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, checkout_id):
        """Poll payment status. Add ?refresh=1 to ask Daraja for the final
        result (reconciliation when a callback was missed)."""
        try:
            p = Payment.objects.get(checkout_id=checkout_id)
        except Payment.DoesNotExist:
            return Response({"success": False, "message": "Payment not found."}, status=404)
        if request.query_params.get("refresh") == "1":
            try:
                p = services.refresh_status(p)
            except Exception as exc:  # Daraja unreachable: report stored status + note
                return Response({"success": True, "status": p.status, "reference": p.reference,
                                 "mpesa_receipt": p.mpesa_receipt, "refresh_error": str(exc)})
        return Response({"success": True, "status": p.status, "reference": p.reference,
                         "mpesa_receipt": p.mpesa_receipt})


class DonationCreateView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        serializer = DonationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data.pop("fund_slug", None)
        data.pop("sponsorship_case_id", None)
        try:
            payment = services.donate(**data)
        except (ValueError, DarajaError) as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({"success": True, "reference": payment.reference,
                         "checkout_id": payment.checkout_id, "payment_id": payment.id,
                         "amount_ksh": payment.amount_ksh}, status=status.HTTP_201_CREATED)


class PaymentListView(generics.ListAPIView):
    """Staff ledger (Finance role = is_staff)."""

    queryset = Payment.objects.order_by("-id")
    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAdminUser]


class PaymentExportView(APIView):
    """Staff reconciliation CSV."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        from apps.core.permissions import require_action
        denied = require_action(request, "payments", "export")
        if denied: return denied
        import csv, io
        from apps.core.models import audit
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow(["reference", "checkout_id", "purpose", "amount_ksh", "phone", "email",
                    "name", "status", "result_code", "mpesa_receipt", "member_ref", "external_ref", "created_at"])
        for pmt in Payment.objects.order_by("id"):
            w.writerow([pmt.reference, pmt.checkout_id, pmt.purpose, pmt.amount_ksh, pmt.phone,
                        pmt.email, pmt.name, pmt.status, pmt.result_code, pmt.mpesa_receipt,
                        pmt.member_ref, pmt.external_ref, pmt.created_at.isoformat()])
        audit(request.user, "export_payments")
        resp = HttpResponse(out.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="aik-payments.csv"'
        return resp


from apps.core.permissions import staff_role
from . import finance

TreasurerWrite = staff_role("Treasurer", "AIK Super Admin")


class FinanceStaffPermission(permissions.BasePermission):
    """Expense ledger: Treasurer/Super Admin roles, or any staff account."""

    def has_permission(self, request, view):
        from apps.core.permissions import user_has_role
        u = request.user
        return bool(u and u.is_authenticated
                    and (u.is_staff or user_has_role(u, "Treasurer", "AIK Super Admin")))


class FundViewSet(viewsets.ModelViewSet):
    """Donation funds/appeals. Public read; Treasurer/Super Admin write."""

    queryset = Fund.objects.order_by("sort_order", "title")
    serializer_class = FundSerializer
    permission_classes = [TreasurerWrite]
    filterset_fields = ["is_active"]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_active=True)

    @action(detail=True, methods=["get"], permission_classes=[permissions.AllowAny], url_path="public-summary")
    def public_summary(self, request, pk=None):
        """Transparency view: raised/spent/remaining + verified expense titles (never payees)."""
        fund = self.get_object()
        summary = finance.fund_summary(fund)
        recent = (Expense.objects.filter(fund=fund, status=Expense.Status.VERIFIED)
                  .order_by("-expense_date")[:10]
                  .values("title", "category", "amount_ksh", "expense_date"))
        return Response({"fund": fund.slug, "title": fund.title, **summary,
                         "recent_expenses": list(recent)})


class SponsorshipCaseViewSet(viewsets.ModelViewSet):
    queryset = SponsorshipCase.objects.select_related("fund").order_by("-created_at")
    serializer_class = SponsorshipCaseSerializer
    permission_classes = [TreasurerWrite]
    filterset_fields = ["fund", "status"]


class PledgeViewSet(viewsets.ModelViewSet):
    """Public pledge creation; staff list + fulfilment updates."""

    queryset = Pledge.objects.order_by("-id")
    serializer_class = PledgeSerializer
    filterset_fields = ["kind", "status", "fund"]

    def get_permissions(self):
        if self.action == "create":
            return [permissions.AllowAny()]
        return [permissions.IsAdminUser()]

    def perform_create(self, serializer):
        serializer.instance = finance.create_pledge(**serializer.validated_data)


class ExpenseViewSet(viewsets.ModelViewSet):
    """Staff expense ledger. Treasurer verifies/rejects."""

    queryset = Expense.objects.order_by("-expense_date", "-id")
    serializer_class = ExpenseSerializer
    permission_classes = [FinanceStaffPermission]
    filterset_fields = ["fund", "status", "category"]

    def perform_create(self, serializer):
        serializer.save(entered_by=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[TreasurerWrite])
    def verify(self, request, pk=None):
        expense = finance.verify_expense(self.get_object(), request.user)
        return Response({"success": True, "status": expense.status})

    @action(detail=False, methods=["get"])
    def export(self, request):
        """Staff CSV of the full expense ledger (audited)."""
        from apps.core.permissions import require_action
        denied = require_action(request, "expenses", "export")
        if denied: return denied
        import csv, io
        from django.http import HttpResponse
        from apps.core.models import audit as _audit
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow(["title", "fund", "category", "amount_ksh", "payee", "expense_date",
                    "method", "receipt_ref", "status", "entered_by", "verified_by", "created_at"])
        for e in Expense.objects.select_related("fund", "entered_by", "verified_by").order_by("expense_date", "id"):
            w.writerow([e.title, e.fund.slug if e.fund else "", e.category, e.amount_ksh, e.payee,
                        e.expense_date.isoformat(), e.method, e.receipt_ref, e.status,
                        e.entered_by.username if e.entered_by else "",
                        e.verified_by.username if e.verified_by else "", e.created_at.isoformat()])
        _audit(request.user, "export_expenses")
        resp = HttpResponse(out.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="aik-expenses.csv"'
        return resp

    @action(detail=True, methods=["post"], permission_classes=[TreasurerWrite])
    def reject(self, request, pk=None):
        expense = finance.reject_expense(self.get_object(), request.user)
        return Response({"success": True, "status": expense.status})
