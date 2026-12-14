"""Donation receipts (payments service owns its own paid-effects)."""
from django.dispatch import receiver

from apps.notifications import services as notify
from .models import Payment
from .signals import payment_paid


@receiver(payment_paid)
def donation_receipt(sender, payment: Payment, **kwargs):
    if payment.purpose != Payment.Purpose.DONATION:
        return
    notify.queue_sms(
        payment.phone,
        f"Asante sana! Your donation of KES {payment.amount_ksh} to AIK is confirmed. "
        f"Receipt: {payment.mpesa_receipt}.",
        related_ref=payment.mpesa_receipt or payment.reference)
    if payment.email:
        notify.queue_email(
            payment.email, "Thank you for donating to AIK",
            f"Hello {payment.name},\n\nThank you for your donation of KES {payment.amount_ksh}. "
            f"M-Pesa receipt: {payment.mpesa_receipt}.\n",
            related_ref=payment.mpesa_receipt or payment.reference)
