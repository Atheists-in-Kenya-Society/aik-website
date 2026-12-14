from django.contrib import admin
from .models import Order, Product

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "price_ksh", "stock", "is_active")

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("reference", "product", "quantity", "amount_ksh", "status", "created_at")
