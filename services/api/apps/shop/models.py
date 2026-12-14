import secrets

from apps.core.models import TimeStampedModel
from django.db import models


class Product(TimeStampedModel):
    name = models.CharField(max_length=190)
    slug = models.SlugField(max_length=190, unique=True)
    description = models.TextField(blank=True)
    price_ksh = models.PositiveIntegerField()
    stock = models.PositiveIntegerField(default=0, help_text="0 = untracked/unlimited")
    image_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.name} (KES {self.price_ksh})"


class Order(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING_PAYMENT = "pending_payment"
        PAID = "paid"
        FAILED = "failed"
        FULFILLED = "fulfilled"
        CANCELLED = "cancelled"

    reference = models.CharField(max_length=40, unique=True, db_index=True, default="")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="orders")
    quantity = models.PositiveIntegerField(default=1)
    amount_ksh = models.PositiveIntegerField()
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    name = models.CharField(max_length=190, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING_PAYMENT, db_index=True)
    payment = models.OneToOneField("payments.Payment", null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="shop_order")

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = "SHOP-" + secrets.token_hex(5).upper()
        super().save(*args, **kwargs)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.reference} {self.product} x{self.quantity} [{self.status}]"
