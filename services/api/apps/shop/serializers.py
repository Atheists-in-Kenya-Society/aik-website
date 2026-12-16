from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import Bundle, BundleItem, Category, Discount, Order, Product, ProductImage, Review


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug"]


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "product", "file", "external_url", "cloudinary_public_id", "sort_order"]
        read_only_fields = ["id", "product"]


class ProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True, default="")
    avg_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    active_discount_percent = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "slug", "description", "price_ksh", "stock", "image_url",
                  "category", "category_name", "images", "avg_rating", "review_count",
                  "active_discount_percent", "is_active"]

    def get_avg_rating(self, obj):
        vals = [r.rating for r in obj.reviews.filter(is_published=True)]
        return round(sum(vals) / len(vals), 1) if vals else None

    def get_review_count(self, obj):
        return obj.reviews.filter(is_published=True).count()

    def get_active_discount_percent(self, obj):
        from django.utils import timezone
        now = timezone.now()
        codes = Discount.objects.filter(is_active=True, kind=Discount.Kind.PERCENT, value__gt=0)
        for d in codes:
            if (d.starts_at is None or d.starts_at <= now) and (d.ends_at is None or d.ends_at >= now):
                return d.value
        return None


class ReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = ["id", "product", "author_name", "rating", "comment",
                  "is_verified_purchase", "is_published", "created_at"]
        read_only_fields = ["id", "is_verified_purchase", "created_at"]

    def validate_rating(self, value):
        if not (1 <= value <= 5):
            raise serializers.ValidationError("Rating must be 1–5.")
        return value


class DiscountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Discount
        fields = ["id", "code", "kind", "value", "min_spend_ksh", "starts_at", "ends_at",
                  "usage_limit", "used_count", "is_active"]


class BundleItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = BundleItem
        fields = ["id", "product", "product_name", "quantity"]


class BundleSerializer(serializers.ModelSerializer):
    items = BundleItemSerializer(many=True, read_only=True)

    class Meta:
        model = Bundle
        fields = ["id", "name", "slug", "description", "price_ksh", "image_url",
                  "is_active", "products", "items", "created_at"]
        read_only_fields = ["id", "products", "created_at"]


class OrderSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True, default="")
    bundle_name = serializers.CharField(source="bundle.name", read_only=True, default="")

    class Meta:
        model = Order
        fields = ["id", "reference", "product", "product_name", "bundle", "bundle_name",
                  "quantity", "amount_ksh", "discount", "discount_amount_ksh",
                  "phone", "email", "name", "status", "shipment_carrier",
                  "shipment_tracking_code", "shipped_at", "created_at"]
        read_only_fields = ["id", "reference", "amount_ksh", "discount_amount_ksh", "created_at"]

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate_quantity(self, value):
        return max(1, min(20, value))


class CartItemSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)
    bundle = serializers.PrimaryKeyRelatedField(queryset=Bundle.objects.all(), required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, max_value=20, default=1)

    def validate(self, attrs):
        if bool(attrs.get("product")) == bool(attrs.get("bundle")):
            raise serializers.ValidationError("Each cart item needs exactly one of product or bundle.")
        return attrs


class CheckoutCartSerializer(serializers.Serializer):
    items = CartItemSerializer(many=True)
    discount_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    name = serializers.CharField(max_length=190, required=False, allow_blank=True, default="")

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("Cart is empty.")
        return value


class CheckoutSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)
    bundle = serializers.PrimaryKeyRelatedField(queryset=Bundle.objects.all(), required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, max_value=20, default=1)
    discount_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=30)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    name = serializers.CharField(max_length=190, required=False, allow_blank=True, default="")

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate(self, attrs):
        if not attrs.get("product") and not attrs.get("bundle"):
            raise serializers.ValidationError({"product": "Choose a product or a bundle."})
        if attrs.get("product") and attrs.get("bundle"):
            raise serializers.ValidationError("Choose a product or a bundle, not both.")
        return attrs
