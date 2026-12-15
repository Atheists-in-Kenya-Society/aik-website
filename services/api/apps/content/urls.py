from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (ArticleViewSet, ConfirmView, EnquiryCreateView, EnquiryListView,
                    FeedView, InboundEmailViewSet, InboundEmailWebhook, LegalCaseViewSet, MediaKitView, ResourceViewSet,
                    SubscriberListView, SubscribeView)

router = DefaultRouter()
router.register("articles", ArticleViewSet, basename="article")
router.register("subscribers", SubscriberListView, basename="subscriber")
router.register("enquiries", EnquiryListView, basename="enquiry")
router.register("inbound-email", InboundEmailViewSet, basename="inbound-email")
router.register("resources", ResourceViewSet, basename="resource")
router.register("legal-cases", LegalCaseViewSet, basename="legal-case")

urlpatterns = [
    path("newsletter/subscribe/", SubscribeView.as_view(), name="newsletter-subscribe"),
    path("newsletter/confirm/", ConfirmView.as_view(), name="newsletter-confirm"),
    path("contact/", EnquiryCreateView.as_view(), name="contact"),
    path("email-ingest/", InboundEmailWebhook.as_view(), name="email-ingest"),
    path("media-kit/", MediaKitView.as_view(), name="media-kit"),
    path("feed.xml", FeedView.as_view(), name="feed"),
    path("", include(router.urls)),
]
