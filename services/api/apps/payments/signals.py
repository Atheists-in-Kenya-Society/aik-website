from django.dispatch import Signal

# Sent once, the first time a payment transitions to PAID.
# Receivers live in the owning service (memberships, payments for donations).
payment_paid = Signal()
