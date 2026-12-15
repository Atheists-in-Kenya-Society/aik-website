from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import Article, Enquiry, InboundEmail, Subscriber


class ArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Article
        fields = ["id", "title", "slug", "body", "category", "author",
                  "is_published", "published_at", "cover_image", "attachment",
                  "author_bio", "appendix", "references", "footnotes",
                  "theme_color", "heading_font", "body_font", "font_scale",
                  "divider_style", "numbered_sections", "indent_paragraphs", "created_at"]


class SubscriberSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subscriber
        fields = ["id", "email", "status", "topics", "sms_opt_in", "whatsapp_opt_in", "created_at"]


class SubscribeSerializer(serializers.Serializer):
    email = serializers.EmailField()
    topics = serializers.ListField(child=serializers.CharField(max_length=30), required=False, default=list)
    sms_opt_in = serializers.BooleanField(required=False, default=False)
    whatsapp_opt_in = serializers.BooleanField(required=False, default=False)


class EnquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = Enquiry
        fields = ["id", "type", "name", "email", "phone", "subject", "message", "extra",
                  "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]

    def validate_phone(self, value):
        if not value:
            return value
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone


class InboundEmailSerializer(serializers.ModelSerializer):
    class Meta:
        model = InboundEmail
        fields = ["id", "message_id", "sender", "sender_name", "subject", "body", "received_at", "status"]
        read_only_fields = ["id", "message_id", "sender", "sender_name", "subject", "body", "received_at"]


from .models import LegalCase, Resource


class ResourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Resource
        fields = ["id", "title", "slug", "kind", "summary", "external_url", "file_url",
                  "topic", "year", "is_published", "created_at"]


class LegalCaseSerializer(serializers.ModelSerializer):
    class Meta:
        model = LegalCase
        fields = ["id", "title", "court", "year", "summary", "outcome", "document_url"]
