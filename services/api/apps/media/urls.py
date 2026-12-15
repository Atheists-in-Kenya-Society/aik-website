from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CloudinarySignatureView, MediaItemViewSet

router = DefaultRouter()
router.register("items", MediaItemViewSet, basename="media-item")

urlpatterns = [
    path("cloudinary-signature/", CloudinarySignatureView.as_view(), name="cloudinary-signature"),
    path("", include(router.urls)),
]
