from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import Petition, PetitionAttachment, PetitionUpdate, Signature


class PetitionAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = PetitionAttachment
        fields = ["id", "petition", "title", "kind", "description", "file", "external_url", "sort_order", "created_at"]
        read_only_fields = ["id", "petition", "created_at"]


class PetitionUpdateReadSerializer(serializers.ModelSerializer):
    class Meta:
        model = PetitionUpdate
        fields = ["id", "title", "body", "created_at"]


class PetitionSerializer(serializers.ModelSerializer):
    attachments = PetitionAttachmentSerializer(many=True, read_only=True)
    updates = PetitionUpdateReadSerializer(many=True, read_only=True)
    signature_count = serializers.SerializerMethodField()
    progress_pct = serializers.SerializerMethodField()

    class Meta:
        model = Petition
        fields = ["id", "title", "slug", "summary", "the_ask", "target_authority", "body",
                  "goal_count", "status", "endorsed_by_aik", "image_url", "starts_at", "ends_at",
                  "signature_count", "progress_pct", "attachments", "updates", "created_at"]

    def get_signature_count(self, obj):
        return obj.signatures.filter(status="verified").count()

    def get_progress_pct(self, obj):
        if not obj.goal_count:
            return None
        return round(100 * self.get_signature_count(obj) / obj.goal_count, 1)


class SignatureSerializer(serializers.ModelSerializer):
    """Masked by design: raw ID numbers do not exist in the DB, and the
    hash is never exposed — staff see name/contact + last-4 only."""

    petition_title = serializers.CharField(source="petition.title", read_only=True)

    class Meta:
        model = Signature
        fields = ["id", "petition", "petition_title", "full_name", "id_last4", "phone", "email",
                  "county", "constituency", "phone_verified", "email_verified", "consent_comms",
                  "is_member", "status", "created_at"]


class OtpRequestSerializer(serializers.Serializer):
    contact_type = serializers.ChoiceField(choices=["phone", "email"])
    contact_value = serializers.CharField(max_length=320)


class SignSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=190)
    id_number = serializers.CharField(max_length=20, write_only=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    otp_code = serializers.CharField(max_length=6, write_only=True)
    county = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    constituency = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    consent_comms = serializers.BooleanField(required=False, default=False)

    def validate_phone(self, value):
        if not value:
            return ""
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone


class PetitionUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = PetitionUpdate
        fields = ["id", "petition", "title", "body", "created_at"]
        read_only_fields = ["id", "petition", "created_at"]
