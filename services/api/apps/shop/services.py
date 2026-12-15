"""Shop orders reuse the payments service (purpose=shop) for STK Push."""
from django.utils import timezone

from apps.notifications import services as notify
from apps.payments import services as payments
from apps.payments.models import Payment
from .models import Bundle, Discount, Order, Product


def resolve_discount(code: str, subtotal: int) -> tuple[Discount | None, int]:
    if not code:
        return None, 0
    discount = Discount.objects.filter(code__iexact=code.strip(), is_active=True).first()
    now = timezone.now()
    if discount is None:
        raise ValueError("Discount code not found.")
    if discount.starts_at and discount.starts_at > now:
        raise ValueError("This discount has not started yet.")
    if discount.ends_at and discount.ends_at < now:
        raise ValueError("This discount has expired.")
    if discount.usage_limit is not None and discount.used_count >= discount.usage_limit:
        raise ValueError("This discount code is fully used.")
    if subtotal < discount.min_spend_ksh:
        raise ValueError(f"This code needs a minimum spend of KES {discount.min_spend_ksh:,}.")
    amount = round(subtotal * discount.value / 100) if discount.kind == Discount.Kind.PERCENT else discount.value
    return discount, max(0, min(amount, subtotal))


def place_order(*, product: Product | None = None, bundle: Bundle | None = None, quantity: int = 1,
                phone: str, email: str = "", name: str = "", discount_code: str = "",
                client=None) -> tuple[Order, Payment]:
    anchor = product
    if bundle is not None:
        if not bundle.is_active:
            raise ValueError("Bundle is not available.")
        items = list(bundle.bundleitem_set.select_related("product"))
        if not items:
            raise ValueError("Bundle has no products.")
        for item in items:
            if item.product.stock and item.product.stock < item.quantity * quantity:
                raise ValueError(f"Not enough stock for {item.product.name}.")
        subtotal_unit = bundle.price_ksh or sum(i.product.price_ksh * i.quantity for i in items)
        anchor = items[0].product
    else:
        if not product.is_active:
            raise ValueError("Product is not available.")
        if product.stock and quantity > product.stock:
            raise ValueError("Not enough stock.")
        subtotal_unit = product.price_ksh
    subtotal = subtotal_unit * quantity
    discount, discount_amount = resolve_discount(discount_code, subtotal)
    total = max(1, subtotal - discount_amount)
    order = Order.objects.create(
        product=anchor, bundle=bundle, quantity=quantity, amount_ksh=total,
        discount=discount, discount_amount_ksh=discount_amount,
        phone=phone, email=email, name=name)
    payment = payments.initiate_stk(
        purpose=Payment.Purpose.SHOP, amount_ksh=total, phone=phone,
        email=email, name=name, external_ref=order.reference,
        description="AIK Shop", client=client)
    order.payment = payment
    order.save(update_fields=["payment", "updated_at"])
    return order, payment


def mark_order_paid(payment: Payment) -> Order | None:
    order = Order.objects.filter(payment=payment).select_related("product", "bundle").first()
    if order is None or order.status in (Order.Status.PAID, Order.Status.FULFILLED,
                                         Order.Status.SHIPPED, Order.Status.DELIVERED):
        return order
    order.status = Order.Status.PAID
    order.save(update_fields=["status", "updated_at"])
    if order.discount_id:
        Discount.objects.filter(pk=order.discount_id).update(used_count=order.discount.used_count + 1)
    if order.bundle_id:
        for item in order.bundle.bundleitem_set.all():
            if item.product.stock:
                Product.objects.filter(pk=item.product.pk).update(
                    stock=max(0, item.product.stock - item.quantity * order.quantity))
    elif order.product is not None and order.product.stock:
        Product.objects.filter(pk=order.product.pk).update(
            stock=max(0, order.product.stock - order.quantity))
    return order


def notify_order_update(order: Order, *, message: str = "", author=None) -> Order:
    """Send the buyer a status/shipment message (email + SMS where on file)."""
    parts = [f"Update on your AIK order {order.reference}: {order.get_status_display()}."]
    if order.shipment_carrier or order.shipment_tracking_code:
        parts.append(f"Carrier: {order.shipment_carrier or '—'} · Tracking: {order.shipment_tracking_code or '—'}.")
    if message:
        parts.append(message)
    text = " ".join(parts)
    if order.phone:
        notify.queue_sms(order.phone, text[:480], related_ref=f"order:{order.reference}")
    if order.email:
        notify.queue_email(order.email, f"AIK order {order.reference}: {order.get_status_display()}",
                           text + "\n", related_ref=f"order:{order.reference}")
    return order


def shop_stats() -> dict:
    from django.db.models import Avg, Count, Sum
    paid_orders = Order.objects.filter(status__in=["paid", "processing", "shipped", "delivered", "fulfilled"])
    by_product = (paid_orders.values("product__name").annotate(units=Sum("quantity"),
                  revenue=Sum("amount_ksh"), orders=Count("id")).order_by("-revenue")[:10])
    by_category = (paid_orders.values("product__category__name").annotate(
        revenue=Sum("amount_ksh"), orders=Count("id")).order_by("-revenue")[:10])
    from .models import Review
    reviews = Review.objects.filter(is_published=True)
    return {
        "revenue_ksh": int(paid_orders.aggregate(s=Sum("amount_ksh"))["s"] or 0),
        "orders_paid": paid_orders.count(),
        "by_product": list(by_product),
        "by_category": list(by_category),
        "by_status": {s: Order.objects.filter(status=s).count() for s in Order.Status.values},
        "reviews_count": reviews.count(),
        "reviews_avg": reviews.aggregate(a=Avg("rating"))["a"],
        "bundles_sold": Order.objects.filter(bundle__isnull=False, status__in=["paid", "shipped", "delivered", "fulfilled"]).count(),
    }
