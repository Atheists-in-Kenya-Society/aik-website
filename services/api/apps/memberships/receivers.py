"""Activation + welcome messages when a membership fee payment lands."""
from django.dispatch import receiver

from apps.notifications import services as notify
from apps.payments.models import Payment
from apps.payments.signals import payment_paid
from . import services as memberships


@receiver(payment_paid)
def activate_membership(sender, payment: Payment, **kwargs):
    member = memberships.activate_member(payment)
    if member is None or payment.purpose != Payment.Purpose.MEMBERSHIP:
        return
    notify.queue_sms(
        payment.phone,
        f"Karibu AIK! Your membership ({payment.member_ref}) is active. Receipt: {payment.mpesa_receipt}.",
        related_ref=payment.mpesa_receipt or payment.reference)
    notify.queue_email(
        payment.email, "Your AIK membership is active",
        f"Hello {member.full_name},\n\nYour Atheists In Kenya Society membership {payment.member_ref} "
        f"is now active until {member.expiry_date}. M-Pesa receipt: {payment.mpesa_receipt}.\n",
        related_ref=payment.mpesa_receipt or payment.reference)
