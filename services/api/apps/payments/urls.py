from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (DarajaCallbackView, DonationCreateView, ExpenseViewSet, FundViewSet,
                    PaymentExportView, PaymentListView, PaymentStatusView, PledgeViewSet,
                    SponsorshipCaseViewSet)

router = DefaultRouter()
router.register("funds", FundViewSet, basename="fund")
router.register("cases", SponsorshipCaseViewSet, basename="sponsorship-case")
router.register("pledges", PledgeViewSet, basename="pledge")
router.register("expenses", ExpenseViewSet, basename="expense")

urlpatterns = [
    path("", PaymentListView.as_view(), name="payment-list"),
    path("donations/", DonationCreateView.as_view(), name="donation-create"),
    path("daraja/callback/", DarajaCallbackView.as_view(), name="daraja-callback"),
    path("status/<str:checkout_id>/", PaymentStatusView.as_view(), name="payment-status"),
    path("export/", PaymentExportView.as_view(), name="payment-export"),
    path("", include(router.urls)),
]
