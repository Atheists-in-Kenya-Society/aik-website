"""Shop API: catalogue (multi-image products), reviews, discounts & bundles,
STK checkout, order fulfilment + buyer messaging, and sales analytics."""
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.core.models import audit
from apps.core.permissions import staff_role
from apps.payments.daraja import DarajaError
from . import services
from .models import Bundle, BundleItem, Category, Discount, Order, Product, ProductImage, Review
from .serializers import (BundleSerializer, CategorySerializer, CheckoutCartSerializer, CheckoutSerializer,
                          DiscountSerializer, OrderSerializer, ProductImageSerializer,
                          ProductSerializer, ReviewSerializer)

ShopWrite = staff_role("AIK Super Admin", "Content Editor", "Media Manager", "Treasurer")


class PublicWriteThrottle(AnonRateThrottle):
    scope = "public_write"


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.order_by("name")
    serializer_class = CategorySerializer
    permission_classes = [ShopWrite]


class ProductViewSet(viewsets.ModelViewSet):
    lookup_value_regex = r"[^/]+"

    def get_object(self):
        from django.shortcuts import get_object_or_404
        key = self.kwargs.get("pk", "")
        if str(key).isdigit():
            obj = get_object_or_404(self.get_queryset(), pk=key)
        else:
            obj = get_object_or_404(self.get_queryset(), slug=key)
        self.check_object_permissions(self.request, obj)
        return obj
    queryset = Product.objects.order_by("name")
    serializer_class = ProductSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    permission_classes = [ShopWrite]
    filterset_fields = ["category", "is_active"]
    search_fields = ["name", "description"]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_active=True)

    @action(detail=True, methods=["post", "delete"], url_path=r"images(?:/(?P<image_id>[0-9]+))?")
    def images(self, request, pk=None, image_id=None):
        product = self.get_object()
        if request.method == "DELETE":
            deleted, _ = product.images.filter(id=image_id).delete()
            return Response({"success": bool(deleted)})
        serializer = ProductImageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(product=product)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ReviewViewSet(viewsets.ModelViewSet):
    queryset = Review.objects.order_by("-id")
    serializer_class = ReviewSerializer
    permission_classes = [ShopWrite]
    filterset_fields = ["product", "is_published"]

    def get_permissions(self):
        if self.action == "create":
            return [permissions.AllowAny()]
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [ShopWrite()]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_published=True)

    def perform_create(self, serializer):
        product = serializer.validated_data["product"]
        email = str(self.request.data.get("email", ""))
        verified = bool(email and Order.objects.filter(
            product=product, email__iexact=email,
            status__in=["paid", "processing", "shipped", "delivered", "fulfilled"]).exists())
        serializer.save(is_verified_purchase=verified,
                        is_published=verified or (self.request.user and self.request.user.is_staff))


class DiscountViewSet(viewsets.ModelViewSet):
    queryset = Discount.objects.order_by("-id")
    serializer_class = DiscountSerializer
    permission_classes = [ShopWrite]


class BundleViewSet(viewsets.ModelViewSet):
    queryset = Bundle.objects.order_by("name")
    serializer_class = BundleSerializer
    permission_classes = [ShopWrite]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_active=True)

    def _sync_items(self, bundle, data):
        items = data.get("items") or []
        bundle.bundleitem_set.all().delete()
        for item in items:
            BundleItem.objects.create(bundle=bundle, product_id=item["product"], quantity=item.get("quantity", 1))

    def perform_create(self, serializer):
        bundle = serializer.save()
        self._sync_items(bundle, self.request.data if isinstance(self.request.data, dict) else {})

    def perform_update(self, serializer):
        bundle = serializer.save()
        if isinstance(self.request.data, dict) and "items" in self.request.data:
            self._sync_items(bundle, self.request.data)


class OrderCreateView(APIView):
    """Checkout: product or bundle + optional discount code → STK Push."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        if isinstance(request.data, dict) and request.data.get("website"):
            return Response({"success": True}, status=status.HTTP_202_ACCEPTED)
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        try:
            order, payment = services.place_order(
                product=d.get("product"), bundle=d.get("bundle"), quantity=d.get("quantity", 1),
                phone=d["phone"], email=d.get("email", ""), name=d.get("name", ""),
                discount_code=d.get("discount_code", ""))
        except (ValueError, DarajaError) as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({"success": True, "reference": order.reference,
                         "checkout_id": payment.checkout_id, "payment_id": payment.id,
                         "amount_ksh": order.amount_ksh,
                         "discount_amount_ksh": order.discount_amount_ksh},
                        status=status.HTTP_201_CREATED)


class OrderListView(viewsets.ModelViewSet):
    """Staff order workspace: status + shipment updates with buyer messaging."""

    http_method_names = ["get", "patch", "head", "options", "post"]
    queryset = Order.objects.select_related("product", "bundle", "discount").order_by("-id")
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["status", "bundle"]

    def partial_update(self, request, *args, **kwargs):
        order = self.get_object()
        allowed = {"status", "shipment_carrier", "shipment_tracking_code"}
        for field in allowed:
            if field in request.data:
                setattr(order, field, request.data[field])
        if order.status == Order.Status.SHIPPED and not order.shipped_at:
            from django.utils import timezone
            order.shipped_at = timezone.now()
        order.save(update_fields=[f for f in allowed if f in request.data] +
                   (["shipped_at"] if order.shipped_at else []) + ["updated_at"])
        audit(request.user, "order_updated", order.reference)
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=["post"])
    def notify(self, request, pk=None):
        from apps.core.permissions import require_action
        denied = require_action(request, "orders", "notify")
        if denied: return denied
        """Send the buyer a status/shipment message (email + SMS)."""
        order = self.get_object()
        services.notify_order_update(order, message=str(request.data.get("message", "")), author=request.user)
        audit(request.user, "order_buyer_notified", order.reference)
        return Response({"success": True, "reference": order.reference, "status": order.status})


class OrderLookupView(APIView):
    """Public order tracking: reference + the phone used at checkout."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, reference):
        order = Order.objects.filter(reference=reference).select_related("product", "bundle", "payment").first()
        phone = (request.query_params.get("phone", "") or "").replace(" ", "").replace("-", "")
        if order is None or not phone or phone.lstrip("+") not in (order.phone, "0" + order.phone[3:], order.phone[3:]):
            return Response({"success": False, "message": "Order not found for that phone."}, status=404)
        return Response({"success": True, "reference": order.reference,
                         "product": order.product.name if order.product_id else None,
                         "bundle": order.bundle.name if order.bundle_id else None,
                         "quantity": order.quantity, "amount_ksh": order.amount_ksh,
                         "discount_amount_ksh": order.discount_amount_ksh,
                         "status": order.status,
                         "shipment_carrier": order.shipment_carrier,
                         "shipment_tracking_code": order.shipment_tracking_code,
                         "payment_status": order.payment.status if order.payment else None,
                         "mpesa_receipt": order.payment.mpesa_receipt if order.payment else None})


class ShopStatsView(APIView):
    """Staff sales analytics: by product/category, reviews, order pipeline."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        return Response(services.shop_stats())


class CartCheckoutView(APIView):
    """One STK Push for the whole cart (products and/or bundles)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        if isinstance(request.data, dict) and request.data.get("website"):
            return Response({"success": True}, status=status.HTTP_202_ACCEPTED)
        serializer = CheckoutCartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        items = [(i.get("product"), i.get("bundle"), i.get("quantity", 1)) for i in d["items"]]
        try:
            orders, payment = services.place_cart_order(
                items=items, phone=d["phone"], email=d.get("email", ""),
                name=d.get("name", ""), discount_code=d.get("discount_code", ""))
        except (ValueError, DarajaError) as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({
            "success": True,
            "references": [o.reference for o in orders],
            "checkout_id": payment.checkout_id, "payment_id": payment.id,
            "amount_ksh": payment.amount_ksh,
            "discount_amount_ksh": sum(o.discount_amount_ksh for o in orders),
        }, status=status.HTTP_201_CREATED)


class OrderHistoryView(APIView):
    """Buyer order history + shipment progress (match by email and/or phone)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        email = (request.query_params.get("email", "") or "").strip().lower()
        phone_raw = (request.query_params.get("phone", "") or "").strip()
        from apps.core.phones import normalize_ke_phone
        phone = normalize_ke_phone(phone_raw) if phone_raw else ""
        if not email and not phone:
            return Response({"success": False, "message": "Provide the email or phone used at checkout."}, status=422)
        qs = Order.objects.select_related("product", "bundle", "discount").order_by("-created_at")
        if email and phone:
            qs = qs.filter(email__iexact=email, phone=phone)
        elif email:
            qs = qs.filter(email__iexact=email)
        else:
            qs = qs.filter(phone=phone)
        steps = ["pending_payment", "paid", "processing", "shipped", "delivered"]
        results = []
        for o in qs[:25]:
            results.append({
                **OrderSerializer(o).data,
                "progress_step": steps.index(o.status) if o.status in steps else -1,
                "progress_steps": steps,
            })
        return Response({"success": True, "results": results})


class OrderTrackingView(APIView):
    """Public shipment progress by order reference (unguessable SHOP-XXXX code)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, reference):
        order = (Order.objects.filter(reference=reference)
                 .select_related("product", "bundle", "payment").first())
        if order is None:
            return Response({"success": False, "message": "Order not found."}, status=404)
        steps = ["pending_payment", "paid", "processing", "shipped", "delivered"]
        return Response({
            "success": True,
            "reference": order.reference,
            "product": order.product.name if order.product_id else None,
            "bundle": order.bundle.name if order.bundle_id else None,
            "quantity": order.quantity,
            "amount_ksh": order.amount_ksh,
            "status": order.status,
            "progress_step": steps.index(order.status) if order.status in steps else -1,
            "progress_steps": steps,
            "shipment_carrier": order.shipment_carrier,
            "shipment_tracking_code": order.shipment_tracking_code,
            "created_at": order.created_at.isoformat(),
        })
