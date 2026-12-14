from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import MediaItemViewSet

router = DefaultRouter()
router.register("items", MediaItemViewSet, basename="media-item")

urlpatterns = [path("", include(router.urls))]
