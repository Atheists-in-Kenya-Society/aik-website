from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import NotificationViewSet, ProviderStatusView

router = DefaultRouter()
router.register("", NotificationViewSet, basename="notification")

urlpatterns = [
    path("providers/", ProviderStatusView.as_view(), name="provider-status"),
    path("", include(router.urls)),
]
