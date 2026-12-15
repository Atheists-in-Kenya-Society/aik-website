from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (NotificationStatsView, NotificationTemplateViewSet,
                    NotificationViewSet, ProviderStatusView, ProviderTestView)

router = DefaultRouter()
router.register("templates", NotificationTemplateViewSet, basename="notification-template")
router.register("", NotificationViewSet, basename="notification")

urlpatterns = [
    path("providers/", ProviderStatusView.as_view(), name="provider-status"),
    path("providers/test/<str:kind>/", ProviderTestView.as_view(), name="provider-test"),
    path("stats/", NotificationStatsView.as_view(), name="notification-stats"),
    path("", include(router.urls)),
]
