from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import (Article, ArticleComment, ArticleLike, CannedResponse, Enquiry, EnquiryMessage,
                       HeroSlide, InboundEmail, PageSection, Subscriber)


ARTICLE_ALLOWED_TAGS = ["p", "br", "strong", "em", "u", "s", "code", "pre", "a", "h1", "h2", "h3", "h4",
                        "blockquote", "ul", "ol", "li", "hr", "img", "audio", "video", "source"]
ARTICLE_ALLOWED_ATTRS = {"a": ["href", "title", "target", "rel", "class"], "img": ["src", "alt", "title"],
                       "audio": ["src", "controls"], "video": ["src", "controls", "poster"], "source": ["src", "type"]}


def _clean_html(value: str) -> str:
    if not value or "<" not in value:
        return value
    import bleach
    return bleach.clean(value, tags=ARTICLE_ALLOWED_TAGS, attributes=ARTICLE_ALLOWED_ATTRS, strip=True)


class ArticleSerializer(serializers.ModelSerializer):
    like_count = serializers.SerializerMethodField()
    comment_count = serializers.SerializerMethodField()

    def get_like_count(self, obj):
        return obj.likes.count()

    def get_comment_count(self, obj):
        return obj.comments.filter(is_published=True).count()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Older rows may hold raw HTML in `body`; clean on read so public
        # rendering never leaks markup as text (or unsafe markup at all).
        for field in ("body", "body_html"):
            if data.get(field):
                data[field] = _clean_html(data[field])
        return data

    def validate_body(self, value):
        return _clean_html(value)

    def validate_body_html(self, value):
        return _clean_html(value)
    class Meta:
        model = Article
        fields = ["id", "title", "slug", "subtitle", "body", "body_html", "category", "author",
                  "is_published", "published_at", "cover_image", "attachment",
                  "author_bio", "appendix", "references", "footnotes",
                  "theme_color", "heading_font", "body_font", "font_scale",
                  "divider_style", "numbered_sections", "indent_paragraphs",
                  "like_count", "comment_count", "views_count", "created_at"]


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
    thread_messages = serializers.SerializerMethodField()

    def get_thread_messages(self, obj):
        return EnquiryMessageSerializer(obj.thread_messages.all(), many=True).data
    class Meta:
        model = Enquiry
        fields = ["id", "type", "name", "email", "phone", "subject", "message", "extra",
                  "status", "assigned_to", "mailbox", "thread_messages", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_phone(self, value):
        if not value:
            return value
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate(self, attrs):
        # New enquiries need at least one reply channel (staff inbox edits skip this).
        if self.instance is None and not (attrs.get("email") or attrs.get("phone")):
            raise serializers.ValidationError(
                "Provide an email or phone number so we can reply to you.")
        return attrs


class InboundEmailSerializer(serializers.ModelSerializer):
    thread_messages = serializers.SerializerMethodField()

    def get_thread_messages(self, obj):
        return EnquiryMessageSerializer(obj.thread_messages.all(), many=True).data
    class Meta:
        model = InboundEmail
        fields = ["id", "message_id", "sender", "sender_name", "subject", "body", "received_at",
                  "status", "assigned_to", "mailbox", "thread_messages"]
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


class HeroSlideSerializer(serializers.ModelSerializer):
    class Meta:
        model = HeroSlide
        fields = ["id", "page_key", "eyebrow", "title", "text", "image_url", "video_url",
                  "cta_label", "cta_url", "sort_order", "is_active"]


class PageSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PageSection
        fields = ["id", "page_key", "section_key", "heading", "body", "image_url",
                  "sort_order", "is_active", "is_draft"]


class EnquiryMessageSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.username", read_only=True, default="")
    attachment_url = serializers.SerializerMethodField()
    attachment_name = serializers.SerializerMethodField()

    class Meta:
        model = EnquiryMessage
        fields = ["id", "author", "author_name", "body", "channel", "sent_to", "created_at",
                  "attachment", "attachment_url", "attachment_name"]
        read_only_fields = ["id", "author", "sent_to", "created_at", "attachment_url", "attachment_name"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["attachment"] = data.get("attachment_url") or None
        return data

    def get_attachment_url(self, obj):
        return obj.attachment.url if obj.attachment else ""

    def get_attachment_name(self, obj):
        if not obj.attachment:
            return ""
        import re as _re
        base = obj.attachment.name.rsplit("/", 1)[-1]
        # Hide Django storage's random collision suffix (name_AbC1234.ext)
        return _re.sub(r"_[A-Za-z0-9]{7}(\.[^.]+)$", r"\1", base)


class CannedResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = CannedResponse
        fields = ["id", "title", "category", "mailbox", "subject", "body", "is_active"]


class ArticleCommentSerializer(serializers.ModelSerializer):
    replies = serializers.SerializerMethodField()

    class Meta:
        model = ArticleComment
        fields = ["id", "article", "author_name", "email", "body", "parent",
                  "is_published", "created_at", "replies"]
        read_only_fields = ["id", "article", "is_published", "created_at"]

    def get_replies(self, obj):
        kids = obj.replies.filter(is_published=True).order_by("created_at")
        return ArticleCommentSerializer(kids, many=True, context=self.context).data if kids else []
