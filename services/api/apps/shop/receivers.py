from django.dispatch import receiver

from apps.payments.models import Payment
from apps.payments.signals import payment_paid
from . import services as shop


@receiver(payment_paid)
def shop_order_paid(sender, payment: Payment, **kwargs):
    if payment.purpose == Payment.Purpose.SHOP:
        shop.mark_order_paid(payment)
