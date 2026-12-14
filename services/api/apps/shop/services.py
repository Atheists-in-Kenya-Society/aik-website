"""Shop orders reuse the payments service (purpose=shop) for STK Push."""
from apps.payments import services as payments
from apps.payments.models import Payment
from .models import Order, Product


def place_order(*, product: Product, quantity: int, phone: str, email: str = "",
                name: str = "", client=None) -> tuple[Order, Payment]:
    if not product.is_active:
        raise ValueError("Product is not available.")
    if product.stock and quantity > product.stock:
        raise ValueError("Not enough stock.")
    order = Order.objects.create(product=product, quantity=quantity,
                                 amount_ksh=product.price_ksh * quantity,
                                 phone=phone, email=email, name=name)
    payment = payments.initiate_stk(
        purpose=Payment.Purpose.SHOP, amount_ksh=order.amount_ksh, phone=phone,
        email=email, name=name, external_ref=order.reference,
        description="AIK Shop", client=client)
    order.payment = payment
    order.save(update_fields=["payment", "updated_at"])
    return order, payment


def mark_order_paid(payment: Payment) -> Order | None:
    order = Order.objects.filter(payment=payment).first()
    if order is None or order.status in (Order.Status.PAID, Order.Status.FULFILLED):
        return order
    order.status = Order.Status.PAID
    order.save(update_fields=["status", "updated_at"])
    if order.product.stock:
        Product.objects.filter(pk=order.product.pk).update(stock=max(0, order.product.stock - order.quantity))
    return order
