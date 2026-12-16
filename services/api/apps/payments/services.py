"""Payments application service — the only place business rules touch Daraja."""
import secrets

from django.db import transaction

from apps.core.phones import normalize_ke_phone
from .daraja import DarajaError, get_client, parse_callback, status_from_result_code
from .models import Payment
from .signals import payment_paid


def _ref(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(6).upper()}"


def initiate_stk(*, purpose: str, amount_ksh: int, phone: str, email: str = "",
                 name: str = "", member_ref: str = "", external_ref: str = "",
                 fund=None, sponsorship_case=None, updates_consent: bool = False,
                 description: str = "AIK Payment", client=None) -> Payment:
    """Create a pending ledger row and fire STK Push. Marks FAILED if Daraja rejects.
    Deliberately NOT atomic around the external call: the failed ledger row
    must persist for reconciliation/retry even when Daraja rejects."""
    phone254 = normalize_ke_phone(phone)
    if not phone254:
        raise ValueError("Invalid phone number")
    if amount_ksh < 1:
        raise ValueError("Invalid amount")
    payment = Payment.objects.create(
        reference=_ref("MEM" if purpose == Payment.Purpose.MEMBERSHIP else "EVT" if purpose == Payment.Purpose.EVENT else "DON"),
        purpose=purpose, amount_ksh=amount_ksh, phone=phone254,
        email=email, name=name, member_ref=member_ref, external_ref=external_ref,
        fund=fund, sponsorship_case=sponsorship_case, updates_consent=updates_consent)
    try:
        result = (client or get_client()).stk_push(phone254, amount_ksh, payment.reference, description)
    except DarajaError:
        payment.status = Payment.Status.FAILED
        payment.save(update_fields=["status", "updated_at"])
        raise
    payment.checkout_id = result["checkout_id"]
    payment.save(update_fields=["checkout_id", "updated_at"])
    return payment


def donate(*, amount_ksh: int, phone: str, email: str = "", name: str = "",
           anonymous: bool = False, fund=None, sponsorship_case=None, updates_consent: bool = False, client=None) -> Payment:
    if not anonymous and len((name or "").strip()) < 2:
        raise ValueError("Donor name required (or choose anonymous)")
    return initiate_stk(
        purpose=Payment.Purpose.DONATION, amount_ksh=amount_ksh, phone=phone,
        email=email, name="Anonymous donor" if anonymous else name.strip(),
        fund=fund, sponsorship_case=sponsorship_case, updates_consent=updates_consent,
        description="AIK Donation", client=client)


def _apply_result(payment: Payment, code, receipt=None, amount=None) -> Payment:
    """Single transition point used by callbacks and status refresh."""
    from apps.core.models import audit
    if amount is not None and amount != payment.amount_ksh:
        audit(None, "payment_amount_mismatch",
              f"{payment.reference}: callback amount {amount} != ledger {payment.amount_ksh}")
    if payment.status == Payment.Status.PAID:
        return payment  # idempotent
    was_pending = payment.status == Payment.Status.PENDING
    payment.status = status_from_result_code(code)
    payment.result_code = code
    if receipt:
        payment.mpesa_receipt = receipt
    payment.save(update_fields=["status", "result_code", "mpesa_receipt", "updated_at"])
    if was_pending and payment.status == Payment.Status.PAID:
        from django.db import transaction as _tx
        _tx.on_commit(lambda: payment_paid.send(sender=Payment, payment=payment))
    return payment


def refresh_status(payment: Payment, client=None) -> Payment:
    """Ask Daraja for the final result (used when a callback was missed).
    Note: the query endpoint returns no receipt number; a late callback or
    bank reconciliation supplies it afterwards."""
    if payment.status == Payment.Status.PAID or not payment.checkout_id:
        return payment
    data = (client or get_client()).stk_status(payment.checkout_id)
    code_raw = data.get("ResultCode")
    if code_raw is None:
        return payment
    try:
        code = int(code_raw)
    except (TypeError, ValueError):
        return payment
    return _apply_result(payment, code)


@transaction.atomic
def handle_callback(payload: dict) -> Payment | None:
    """Apply a Daraja callback. Idempotent: duplicates change nothing."""
    parsed = parse_callback(payload)
    if not parsed["checkout_id"]:
        return None
    try:
        payment = Payment.objects.select_for_update().get(checkout_id=parsed["checkout_id"])
    except Payment.DoesNotExist:
        return None
    return _apply_result(payment, parsed["result_code"], parsed["receipt"], parsed["amount"])
