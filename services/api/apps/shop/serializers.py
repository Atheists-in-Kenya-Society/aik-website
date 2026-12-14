from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import Order, Product


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "name", "slug", "description", "price_ksh", "stock", "image_url", "is_active"]


class OrderSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ["id", "reference", "product", "quantity", "amount_ksh", "phone", "email",
                  "name", "status", "created_at"]
        read_only_fields = ["id", "reference", "amount_ksh", "status", "created_at"]

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate_quantity(self, value):
        return max(1, min(20, value))
