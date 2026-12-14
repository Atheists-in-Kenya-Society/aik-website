from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import OrderCreateView, OrderListView, OrderLookupView, ProductViewSet

router = DefaultRouter()
router.register("products", ProductViewSet, basename="product")
router.register("orders", OrderListView, basename="order")

urlpatterns = [
    path("checkout/", OrderCreateView.as_view(), name="shop-checkout"),
    path("orders/<str:reference>/", OrderLookupView.as_view(), name="shop-order-lookup"),
    path("", include(router.urls)),
]
