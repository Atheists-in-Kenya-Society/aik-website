from django.contrib import admin
from .models import Payment

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("reference", "purpose", "amount_ksh", "phone", "status", "mpesa_receipt", "created_at")
    list_filter = ("purpose", "status")
    search_fields = ("reference", "checkout_id", "phone", "email", "mpesa_receipt")
