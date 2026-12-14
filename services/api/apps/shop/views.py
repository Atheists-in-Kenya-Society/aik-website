"""Shop service API: product catalogue, STK checkout (via payments),
public order tracking, and the staff order list."""
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.payments.daraja import DarajaError
from . import services
from .models import Order, Product
from .serializers import OrderSerializer, ProductSerializer


class PublicWriteThrottle(AnonRateThrottle):
    scope = "public_write"


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    filterset_fields = ["is_active"]

    def get_queryset(self):
        qs = Product.objects.order_by("name")
        if self.request.user and self.request.user.is_authenticated:
            return qs
        return qs.filter(is_active=True)


class OrderCreateView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        serializer = OrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order, payment = services.place_order(
                product=serializer.validated_data["product"],
                quantity=serializer.validated_data.get("quantity", 1),
                phone=serializer.validated_data["phone"],
                email=serializer.validated_data.get("email", ""),
                name=serializer.validated_data.get("name", ""))
        except (ValueError, DarajaError) as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({"success": True, "reference": order.reference,
                         "checkout_id": payment.checkout_id, "payment_id": payment.id,
                         "amount_ksh": order.amount_ksh}, status=status.HTTP_201_CREATED)


class OrderListView(viewsets.ReadOnlyModelViewSet):
    queryset = Order.objects.order_by("-id")
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["status"]


class OrderLookupView(APIView):
    """Public order tracking: reference + the phone used at checkout."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, reference):
        order = Order.objects.filter(reference=reference).select_related("product", "payment").first()
        phone = (request.query_params.get("phone", "") or "").replace(" ", "").replace("-", "")
        if order is None or not phone or phone.lstrip("+") not in (order.phone, "0" + order.phone[3:], order.phone[3:]):
            return Response({"success": False, "message": "Order not found for that phone."}, status=404)
        return Response({"success": True, "reference": order.reference, "product": order.product.name,
                         "quantity": order.quantity, "amount_ksh": order.amount_ksh,
                         "status": order.status,
                         "payment_status": order.payment.status if order.payment else None,
                         "mpesa_receipt": order.payment.mpesa_receipt if order.payment else None})
