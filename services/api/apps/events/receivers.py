"""Confirm paid-event RSVPs when the STK payment lands."""
from django.dispatch import receiver

from apps.payments.models import Payment
from apps.payments.signals import payment_paid
from . import services
from .models import Attendee


@receiver(payment_paid)
def event_rsvp_paid(sender, payment: Payment, **kwargs):
    if payment.purpose != Payment.Purpose.EVENT:
        return
    attendee = Attendee.objects.filter(payment=payment).first()
    if attendee is None and payment.external_ref:
        attendee = Attendee.objects.filter(ticket_code=payment.external_ref).first()
    if attendee is not None:
        services.confirm_paid_attendee(attendee)
