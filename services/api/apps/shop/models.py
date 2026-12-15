import secrets

from apps.core.models import TimeStampedModel
from django.db import models


class Category(TimeStampedModel):
    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=120, unique=True)

    def __str__(self):  # pragma: no cover - trivial
        return self.name


class Product(TimeStampedModel):
    name = models.CharField(max_length=190)
    slug = models.SlugField(max_length=190, unique=True)
    description = models.TextField(blank=True)
    price_ksh = models.PositiveIntegerField()
    stock = models.PositiveIntegerField(default=0, help_text="0 = untracked/unlimited")
    image_url = models.URLField(blank=True)
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.SET_NULL, related_name="products")
    is_active = models.BooleanField(default=True, db_index=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.name} (KES {self.price_ksh})"


class Order(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING_PAYMENT = "pending_payment"
        PAID = "paid"
        FAILED = "failed"
        FULFILLED = "fulfilled"
        PROCESSING = "processing"
        SHIPPED = "shipped"
        DELIVERED = "delivered"
        CANCELLED = "cancelled"

    reference = models.CharField(max_length=40, unique=True, db_index=True, default="")
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.PROTECT, related_name="orders")
    quantity = models.PositiveIntegerField(default=1)
    amount_ksh = models.PositiveIntegerField()
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    name = models.CharField(max_length=190, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING_PAYMENT, db_index=True)
    payment = models.OneToOneField("payments.Payment", null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="shop_order")
    bundle = models.ForeignKey("Bundle", null=True, blank=True, on_delete=models.SET_NULL, related_name="orders")
    discount = models.ForeignKey("Discount", null=True, blank=True, on_delete=models.SET_NULL, related_name="orders")
    discount_amount_ksh = models.PositiveIntegerField(default=0)
    shipment_carrier = models.CharField(max_length=80, blank=True)
    shipment_tracking_code = models.CharField(max_length=120, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = "SHOP-" + secrets.token_hex(5).upper()
        super().save(*args, **kwargs)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.reference} {self.product} x{self.quantity} [{self.status}]"


class ProductImage(TimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    file = models.FileField(upload_to="shop/products/", blank=True)
    external_url = models.URLField(blank=True)
    cloudinary_public_id = models.CharField(max_length=200, blank=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]


class Review(TimeStampedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    author_name = models.CharField(max_length=120)
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True)
    is_verified_purchase = models.BooleanField(default=False)
    is_published = models.BooleanField(default=True, db_index=True)


class Discount(TimeStampedModel):
    class Kind(models.TextChoices):
        PERCENT = "percent"
        FIXED = "fixed"

    code = models.CharField(max_length=40, unique=True, db_index=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.PERCENT)
    value = models.PositiveIntegerField(help_text="Percent (1-90) or fixed KES")
    min_spend_ksh = models.PositiveIntegerField(default=0)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    usage_limit = models.PositiveIntegerField(null=True, blank=True)
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)


class Bundle(TimeStampedModel):
    name = models.CharField(max_length=190)
    slug = models.SlugField(max_length=190, unique=True)
    description = models.TextField(blank=True)
    price_ksh = models.PositiveIntegerField(null=True, blank=True, help_text="Null = sum of items")
    image_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    products = models.ManyToManyField(Product, through="BundleItem", related_name="bundles")


class BundleItem(TimeStampedModel):
    bundle = models.ForeignKey(Bundle, on_delete=models.CASCADE)
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=1)

    class Meta:
        unique_together = [("bundle", "product")]
