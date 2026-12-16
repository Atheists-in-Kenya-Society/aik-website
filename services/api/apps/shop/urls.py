from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (BundleViewSet, CartCheckoutView, CategoryViewSet, DiscountViewSet,
                    OrderCreateView, OrderHistoryView, OrderListView, OrderLookupView, OrderTrackingView,
                    ProductViewSet, ReviewViewSet, ShopStatsView)

router = DefaultRouter()
router.register("products", ProductViewSet, basename="product")
router.register("orders", OrderListView, basename="order")
router.register("categories", CategoryViewSet, basename="category")
router.register("reviews", ReviewViewSet, basename="review")
router.register("discounts", DiscountViewSet, basename="discount")
router.register("bundles", BundleViewSet, basename="bundle")

urlpatterns = [
    path("checkout/", OrderCreateView.as_view(), name="shop-checkout"),
    path("checkout-cart/", CartCheckoutView.as_view(), name="shop-cart-checkout"),
    path("history/", OrderHistoryView.as_view(), name="shop-order-history"),
    path("stats/", ShopStatsView.as_view(), name="shop-stats"),
    path("orders/<str:reference>/", OrderLookupView.as_view(), name="shop-order-lookup"),
    path("orders/<str:reference>/track/", OrderTrackingView.as_view(), name="shop-order-tracking"),
    path("", include(router.urls)),
]
