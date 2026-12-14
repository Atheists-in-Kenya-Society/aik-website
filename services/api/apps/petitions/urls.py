from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import PetitionViewSet, RequestOtpView, SignatureListView, SignView, WithdrawView

router = DefaultRouter()
router.register("petitions", PetitionViewSet, basename="petition")
router.register("signatures", SignatureListView, basename="signature")

urlpatterns = [
    path("request-otp/", RequestOtpView.as_view(), name="petition-otp"),
    path("petitions/<slug:slug>/sign/", SignView.as_view(), name="petition-sign"),
    path("petitions/<slug:slug>/withdraw/", WithdrawView.as_view(), name="petition-withdraw"),
    path("", include(router.urls)),
]
