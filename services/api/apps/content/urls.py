from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (ArticleCommentAdminViewSet, ArticleViewSet, ConfirmView, EnquiryCreateView, EnquiryListView,
                    CannedResponseViewSet, FeedView, HeroSlideViewSet, InboundEmailViewSet,
                    InboundEmailWebhook, LegalCaseViewSet, MediaKitView, PageContentView,
                    PageSectionViewSet, ResourceViewSet,
                    SubscriberListView, SubscribeView)

router = DefaultRouter()
router.register("articles", ArticleViewSet, basename="article")
router.register("article-comments", ArticleCommentAdminViewSet, basename="article-comment-admin")
router.register("subscribers", SubscriberListView, basename="subscriber")
router.register("enquiries", EnquiryListView, basename="enquiry")
router.register("inbound-email", InboundEmailViewSet, basename="inbound-email")
router.register("hero-slides", HeroSlideViewSet, basename="hero-slide")
router.register("page-sections", PageSectionViewSet, basename="page-section")
router.register("canned-responses", CannedResponseViewSet, basename="canned-response")
router.register("resources", ResourceViewSet, basename="resource")
router.register("legal-cases", LegalCaseViewSet, basename="legal-case")

urlpatterns = [
    path("newsletter/subscribe/", SubscribeView.as_view(), name="newsletter-subscribe"),
    path("newsletter/confirm/", ConfirmView.as_view(), name="newsletter-confirm"),
    path("contact/", EnquiryCreateView.as_view(), name="contact"),
    path("email-ingest/", InboundEmailWebhook.as_view(), name="email-ingest"),
    path("pages/<str:page_key>/", PageContentView.as_view(), name="page-content"),
    path("media-kit/", MediaKitView.as_view(), name="media-kit"),
    path("feed.xml", FeedView.as_view(), name="feed"),
    path("", include(router.urls)),
]
