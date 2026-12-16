from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import Expense, Fund, Payment, Pledge, SponsorshipCase


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ["id", "reference", "checkout_id", "purpose", "amount_ksh", "phone", "email",
                  "name", "status", "result_code", "mpesa_receipt", "member_ref", "created_at"]


class DonationSerializer(serializers.Serializer):
    amount_ksh = serializers.IntegerField(min_value=1, max_value=1_000_000)
    fund_slug = serializers.SlugField(required=False, allow_blank=True, default="")
    sponsorship_case_id = serializers.IntegerField(required=False, allow_null=True)
    phone = serializers.CharField(max_length=30)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    name = serializers.CharField(max_length=190, required=False, allow_blank=True, default="")
    anonymous = serializers.BooleanField(required=False, default=False)
    updates_consent = serializers.BooleanField(required=False, default=False)

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate(self, attrs):
        if not attrs.get("anonymous") and len(attrs.get("name", "").strip()) < 2:
            raise serializers.ValidationError({"name": "Required unless donating anonymously."})
        # Resolve the staff-managed fund/case (donations attach to the real ledger)
        fund = None
        if attrs.get("fund_slug"):
            from .models import Fund
            fund = Fund.objects.filter(slug=attrs["fund_slug"], is_active=True).first()
            if fund is None:
                raise serializers.ValidationError({"fund_slug": "Unknown or inactive fund."})
        case = None
        if attrs.get("sponsorship_case_id"):
            from .models import SponsorshipCase
            case = SponsorshipCase.objects.filter(id=attrs["sponsorship_case_id"], status="active").first()
            if case is None or (fund is not None and case.fund_id != fund.id):
                raise serializers.ValidationError({"sponsorship_case_id": "Case not available for this fund."})
            fund = fund or case.fund
        attrs["fund"] = fund
        attrs["sponsorship_case"] = case
        return attrs


class FundSerializer(serializers.ModelSerializer):
    raised_ksh = serializers.SerializerMethodField()
    spent_ksh = serializers.SerializerMethodField()
    remaining_ksh = serializers.SerializerMethodField()
    progress_pct = serializers.SerializerMethodField()

    class Meta:
        model = Fund
        fields = ["id", "slug", "title", "description", "goal_ksh", "image_url",
                  "allows_in_kind", "sort_order", "is_active",
                  "raised_ksh", "spent_ksh", "remaining_ksh", "progress_pct"]

    def _summary(self, obj):
        from . import finance
        return finance.fund_summary(obj)

    def get_raised_ksh(self, obj): return self._summary(obj)["raised_ksh"]
    def get_spent_ksh(self, obj): return self._summary(obj)["spent_ksh"]
    def get_remaining_ksh(self, obj): return self._summary(obj)["remaining_ksh"]
    def get_progress_pct(self, obj): return self._summary(obj)["progress_pct"]


class SponsorshipCaseSerializer(serializers.ModelSerializer):
    raised_ksh = serializers.SerializerMethodField()
    progress_pct = serializers.SerializerMethodField()

    class Meta:
        model = SponsorshipCase
        fields = ["id", "fund", "title", "need_summary", "target_ksh", "status", "raised_ksh", "progress_pct"]

    def get_raised_ksh(self, obj):
        from . import finance
        return finance.case_summary(obj)["raised_ksh"]

    def get_progress_pct(self, obj):
        from . import finance
        return finance.case_summary(obj)["progress_pct"]


class PledgeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Pledge
        fields = ["id", "fund", "sponsorship_case", "kind", "description", "quantity",
                  "estimated_value_ksh", "donor_name", "phone", "email", "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone


class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Expense
        fields = ["id", "fund", "title", "category", "amount_ksh", "payee", "expense_date",
                  "method", "receipt_ref", "entered_by", "verified_by", "status", "notes", "created_at"]
        read_only_fields = ["id", "entered_by", "verified_by", "status", "created_at"]
