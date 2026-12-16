"""Content service API: articles/blog & press, newsletter subscription
(double opt-in), contact/volunteer enquiries, FoRB/legal resource library,
media kit, and the RSS feed."""
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from django.conf import settings
from django.utils import timezone
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from apps.core.permissions import staff_role

StaffWriteOrReadOnly = staff_role()
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from . import services
from .models import (Article, ArticleComment, ArticleLike, CannedResponse, Enquiry, HeroSlide,
                       InboundEmail, PageSection, Subscriber)
from .serializers import (ArticleCommentSerializer, ArticleSerializer, CannedResponseSerializer, EnquiryMessageSerializer,
                          EnquirySerializer, HeroSlideSerializer, InboundEmailSerializer,
                          PageSectionSerializer, SubscriberSerializer, SubscribeSerializer)


class PublicWriteThrottle(AnonRateThrottle):
    scope = "public_write"


class ArticleViewSet(viewsets.ModelViewSet):
    serializer_class = ArticleSerializer
    lookup_value_regex = r"[^/]+"

    def get_object(self):
        """Articles are addressable by slug (public URLs) or numeric id (staff editor)."""
        from django.shortcuts import get_object_or_404
        slug_or_pk = self.kwargs.get("pk", "")
        qs = self.get_queryset().filter(slug=slug_or_pk) if not str(slug_or_pk).isdigit() else self.get_queryset()
        obj = qs.filter(slug=slug_or_pk).first() if not str(slug_or_pk).isdigit() else None
        if obj is None and str(slug_or_pk).isdigit():
            obj = get_object_or_404(self.get_queryset(), pk=slug_or_pk)
        if obj is None:
            obj = get_object_or_404(self.get_queryset(), slug=slug_or_pk)
        self.check_object_permissions(self.request, obj)
        return obj

    @action(detail=True, methods=["post"], permission_classes=[permissions.AllowAny], throttle_classes=[])
    def like(self, request, pk=None):
        """Toggle a like from a device: {visitor_id} -> {liked, count}."""
        article = self.get_object()
        visitor = str(request.data.get("visitor_id", "")).strip()[:80]
        if not visitor:
            return Response({"message": "visitor_id is required."}, status=400)
        existing = ArticleLike.objects.filter(article=article, visitor_key=visitor).first()
        if existing:
            existing.delete()
            return Response({"liked": False, "count": article.likes.count()})
        ArticleLike.objects.create(article=article, visitor_key=visitor)
        return Response({"liked": True, "count": article.likes.count()}, status=201)

    @action(detail=True, methods=["get", "post"], permission_classes=[permissions.AllowAny], throttle_classes=[])
    def comments(self, request, pk=None):
        """Public comments (published, threaded 1 level) + create with honeypot."""
        article = self.get_object()
        if request.method == "GET":
            qs = article.comments.filter(is_published=True, parent__isnull=True).order_by("created_at")
            return Response(ArticleCommentSerializer(qs, many=True, context={"request": request}).data)
        if request.data.get("website"):
            return Response({"success": True}, status=202)
        name = str(request.data.get("author_name", "")).strip()
        body = str(request.data.get("body", "")).strip()
        if len(name) < 2 or len(body) < 2:
            return Response({"message": "Name and comment are required."}, status=422)
        parent_id = request.data.get("parent") or None
        comment = ArticleComment.objects.create(
            article=article, author_name=name, email=str(request.data.get("email", ""))[:254],
            body=body[:2000], parent_id=parent_id,
            author_user=request.user if request.user and request.user.is_authenticated else None)
        return Response(ArticleCommentSerializer(comment, context={"request": request}).data, status=201)
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    permission_classes = [StaffWriteOrReadOnly]
    filterset_fields = ["category", "is_published"]
    search_fields = ["title", "body"]

    def get_queryset(self):
        qs = Article.objects.order_by("-published_at", "-id")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_published=True)

    def _check_publish(self, data):
        if data.get("is_published"):
            from apps.core.permissions import require_action
            denied = require_action(self.request, "content", "publish")
            if denied:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied(denied.data)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        Article.objects.filter(pk=instance.pk).update(views_count=instance.views_count + 1)
        instance.views_count += 1
        return Response(self.get_serializer(instance).data)

    def perform_create(self, serializer):
        self._check_publish(serializer.validated_data)
        article = serializer.save()
        if article.is_published:
            if not article.published_at:
                from django.utils import timezone
                article.published_at = timezone.now()
                article.save(update_fields=["published_at", "updated_at"])
            services.notify_new_article(article)

    def perform_update(self, serializer):
        self._check_publish(serializer.validated_data)
        was_published = serializer.instance.is_published
        article = serializer.save()
        if article.is_published and not article.published_at:
            from django.utils import timezone
            article.published_at = timezone.now()
            article.save(update_fields=["published_at", "updated_at"])
        if not was_published and article.is_published:
            services.notify_new_article(article)


class SubscribeView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        serializer = SubscribeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        base_url = request.build_absolute_uri("/").rstrip("/")
        services.subscribe(base_url=base_url, **serializer.validated_data)
        return Response({"success": True, "message": "Please check your email to confirm."},
                        status=status.HTTP_201_CREATED)


class ConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        token = request.query_params.get("token", "")
        sub = Subscriber.objects.filter(token=token).first()
        if sub is None or not sub.confirm(token):
            return Response({"success": False, "message": "Invalid token."}, status=404)
        return Response({"success": True, "message": "Subscription confirmed. Asante!"})


class EnquiryCreateView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        if isinstance(request.data, dict) and request.data.get("website"):
            return Response({"success": True}, status=status.HTTP_202_ACCEPTED)
        serializer = EnquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"success": True, "message": "Asante — we have received your message."},
                        status=status.HTTP_201_CREATED)


class SubscriberListView(viewsets.ReadOnlyModelViewSet):
    queryset = Subscriber.objects.order_by("-id")
    serializer_class = SubscriberSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["status"]


class EnquiryListView(viewsets.ModelViewSet):
    """Staff inbox: website enquiries with replies, assignment and mailbox routing."""

    http_method_names = ["get", "patch", "post", "head", "options"]
    serializer_class = EnquirySerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["type", "status", "mailbox", "assigned_to"]

    def get_queryset(self):
        allowed = services.mailboxes_allowed(self.request.user)
        return Enquiry.objects.filter(mailbox__in=allowed).order_by("-id")

    def perform_update(self, serializer):
        obj = serializer.save()
        if obj.mailbox not in services.mailboxes_allowed(self.request.user):
            pass  # assignment handled in `reply` guard; PATCH follows queryset scope

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        enquiry = self.get_object()
        if enquiry.mailbox not in services.mailboxes_allowed(request.user):
            return Response({"message": "Your role cannot access this mailbox."}, status=403)
        upload = request.FILES.get("attachment") or request.FILES.get("file")
        if upload is not None:
            from apps.core.uploads import CHAT_EXTS, MAX_CHAT_BYTES, validate_upload
            _err = validate_upload(upload, allowed_exts=CHAT_EXTS, max_bytes=MAX_CHAT_BYTES, label="attachment")
            if _err:
                return Response({"message": _err}, status=422)
        msg = services.send_enquiry_reply(
            enquiry=enquiry, body=str(request.data.get("body", "")),
            author=request.user, channel=str(request.data.get("channel", "email")),
            subject=str(request.data.get("subject", "")), attachment=upload)
        return Response(EnquiryMessageSerializer(msg).data, status=201)


class InboundEmailViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "patch", "head", "options"]
    queryset = InboundEmail.objects.order_by("-received_at")
    serializer_class = InboundEmailSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["status"]

    def get_queryset(self):
        allowed = services.mailboxes_allowed(self.request.user)
        return InboundEmail.objects.filter(mailbox__in=allowed).order_by("-received_at")

    def partial_update(self, request, *args, **kwargs):
        row = self.get_object()
        updates = {}
        new_status = request.data.get("status")
        if new_status is not None:
            if new_status not in ("new", "in_progress", "replied", "handled"):
                return Response({"message": "Invalid status."}, status=400)
            row.status = new_status
            updates["status"] = new_status
        if "assigned_to" in request.data:
            row.assigned_to_id = request.data["assigned_to"] or None
            updates["assigned_to"] = row.assigned_to
        if "mailbox" in request.data:
            row.mailbox = str(request.data["mailbox"])
            updates["mailbox"] = row.mailbox
        if updates:
            updates["updated_at"] = timezone.now()
            row.save(update_fields=list(updates.keys()))
        return Response(InboundEmailSerializer(row).data)

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        mail = self.get_object()
        if mail.mailbox not in services.mailboxes_allowed(request.user):
            return Response({"message": "Your role cannot access this mailbox."}, status=403)
        upload = request.FILES.get("attachment") or request.FILES.get("file")
        if upload is not None:
            from apps.core.uploads import CHAT_EXTS, MAX_CHAT_BYTES, validate_upload
            _err = validate_upload(upload, allowed_exts=CHAT_EXTS, max_bytes=MAX_CHAT_BYTES, label="attachment")
            if _err:
                return Response({"message": _err}, status=422)
        msg = services.send_enquiry_reply(
            inbound_email=mail, body=str(request.data.get("body", "")),
            author=request.user, channel=str(request.data.get("channel", "email")),
            subject=str(request.data.get("subject", "")), attachment=upload)
        return Response(EnquiryMessageSerializer(msg).data, status=201)


class InboundEmailWebhook(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def post(self, request):
        expected = getattr(settings, "INBOUND_EMAIL_WEBHOOK_SECRET", "")
        if not expected or request.headers.get("X-AIK-Inbound-Secret", "") != expected:
            return Response({"message": "Forbidden."}, status=403)
        data = request.data if isinstance(request.data, dict) else {}
        message_id = str(data.get("message_id", "")).strip()
        sender = str(data.get("sender", "")).strip().lower()
        if not message_id or "@" not in sender:
            return Response({"message": "message_id and sender are required."}, status=400)
        row, created = InboundEmail.objects.get_or_create(message_id=message_id, defaults={
            "sender": sender, "sender_name": str(data.get("sender_name", ""))[:190],
            "subject": str(data.get("subject", ""))[:255], "body": str(data.get("body", ""))[:50000],
            "received_at": data.get("received_at") or timezone.now(),
        })
        return Response({"success": True, "id": row.id, "created": created}, status=201 if created else 200)


import html as _html

from django.http import HttpResponse

from .models import LegalCase, Resource
from .serializers import LegalCaseSerializer, ResourceSerializer


class ResourceViewSet(viewsets.ModelViewSet):
    serializer_class = ResourceSerializer
    permission_classes = [StaffWriteOrReadOnly]
    filterset_fields = ["kind", "topic", "year", "is_published"]
    search_fields = ["title", "summary"]

    def get_queryset(self):
        qs = Resource.objects.order_by("-year", "-id")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_published=True)


class LegalCaseViewSet(viewsets.ModelViewSet):
    queryset = LegalCase.objects.order_by("-year", "-id")
    serializer_class = LegalCaseSerializer
    permission_classes = [StaffWriteOrReadOnly]
    search_fields = ["title", "summary"]


class MediaKitView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        return Response({
            "organisation": "Atheists In Kenya Society (AIK)",
            "boilerplate": ("The Atheists In Kenya Society is a legally registered organisation "
                            "(registered 17 February 2016) promoting equality, dignity and recognition "
                            "for atheists and other non-religious individuals across Kenya. It is the "
                            "first and only atheist organisation in Kenya and an associate member of "
                            "Humanists International."),
            "contact_email": "hello@atheistsinkenya.org",
            "phone_whatsapp": "+254 799 919 666",
            "address": "Summit House, Moi Avenue, Nairobi, Kenya",
            "assets": ResourceSerializer(Resource.objects.filter(kind="media", is_published=True), many=True).data,
        })


class FeedView(APIView):
    """RSS 2.0 of published articles (no extra dependency)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        items = []
        for a in Article.objects.filter(is_published=True).order_by("-published_at")[:30]:
            link = request.build_absolute_uri(f"/#/news")
            items.append(
                "<item>"
                f"<title>{_html.escape(a.title)}</title>"
                f"<link>{_html.escape(link)}</link>"
                f"<description>{_html.escape(a.body[:300])}</description>"
                f"<pubDate>{a.published_at.strftime('%a, %d %b %Y %H:%M:%S GMT') if a.published_at else ''}</pubDate>"
                "</item>")
        xml = ('<?xml version="1.0" encoding="UTF-8"?>'
               '<rss version="2.0"><channel>'
               "<title>Atheists In Kenya Society</title>"
               f"<link>{_html.escape(request.build_absolute_uri('/'))}</link>"
               "<description>News, statements and weekly blog from AIK</description>"
               + "".join(items) +
               "</channel></rss>")
        return HttpResponse(xml, content_type="application/rss+xml")


class HeroSlideViewSet(viewsets.ModelViewSet):
    """Homepage (and per-page) hero carousel slides — editable in the portal."""

    serializer_class = HeroSlideSerializer
    permission_classes = [StaffWriteOrReadOnly]
    filterset_fields = ["page_key", "is_active"]

    def get_queryset(self):
        qs = HeroSlide.objects.order_by("page_key", "sort_order", "id")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_active=True)


class PageSectionViewSet(viewsets.ModelViewSet):
    serializer_class = PageSectionSerializer
    permission_classes = [StaffWriteOrReadOnly]
    filterset_fields = ["page_key", "is_active", "is_draft"]

    def get_queryset(self):
        qs = PageSection.objects.order_by("page_key", "sort_order", "id")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_active=True, is_draft=False)


class PageContentView(APIView):
    """Public CMS payload for a page: active hero slides + visible sections."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, page_key):
        return Response({
            "page_key": page_key,
            "hero_slides": HeroSlideSerializer(
                HeroSlide.objects.filter(page_key=page_key, is_active=True).order_by("sort_order", "id"),
                many=True, context={"request": request}).data,
            "sections": PageSectionSerializer(
                PageSection.objects.filter(page_key=page_key, is_active=True, is_draft=False)
                .order_by("sort_order", "id"), many=True, context={"request": request}).data,
        })


class CannedResponseViewSet(viewsets.ModelViewSet):
    queryset = CannedResponse.objects.order_by("category", "title")
    serializer_class = CannedResponseSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["category", "mailbox", "is_active"]


class ArticleCommentAdminViewSet(viewsets.ModelViewSet):
    """Staff moderation for article comments."""

    queryset = ArticleComment.objects.select_related("article").order_by("-id")
    serializer_class = ArticleCommentSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["article", "is_published"]
    http_method_names = ["get", "patch", "delete", "head", "options"]
