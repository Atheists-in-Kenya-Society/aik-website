"""Content service API: articles/blog & press, newsletter subscription
(double opt-in), contact/volunteer enquiries, FoRB/legal resource library,
media kit, and the RSS feed."""
from rest_framework import permissions, status, viewsets

from apps.core.permissions import staff_role

StaffWriteOrReadOnly = staff_role()
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from . import services
from .models import Article, Enquiry, Subscriber
from .serializers import ArticleSerializer, EnquirySerializer, SubscriberSerializer, SubscribeSerializer


class PublicWriteThrottle(AnonRateThrottle):
    scope = "public_write"


class ArticleViewSet(viewsets.ModelViewSet):
    serializer_class = ArticleSerializer
    permission_classes = [StaffWriteOrReadOnly]
    filterset_fields = ["category", "is_published"]
    search_fields = ["title", "body"]

    def get_queryset(self):
        qs = Article.objects.order_by("-published_at", "-id")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_published=True)

    def perform_create(self, serializer):
        serializer.save()
        article = serializer.instance
        if article.is_published:
            services.notify_new_article(article)

    def perform_update(self, serializer):
        was_published = serializer.instance.is_published
        serializer.save()
        if not was_published and serializer.instance.is_published:
            services.notify_new_article(serializer.instance)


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


class EnquiryListView(viewsets.ReadOnlyModelViewSet):
    queryset = Enquiry.objects.order_by("-id")
    serializer_class = EnquirySerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["type", "status"]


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
