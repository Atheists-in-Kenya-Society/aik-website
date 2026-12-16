from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework.test import APIClient

from apps.payments.models import Payment
from apps.payments.tests import FakeDaraja, callback_payload

from .models import Order, Product


class ShopFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.product = Product.objects.create(name="AIK T-shirt", slug="aik-tshirt",
                                              price_ksh=800, stock=5)

    @patch("apps.payments.services.get_client")
    def test_checkout_paid_decrements_stock(self, mock_get):
        mock_get.return_value = FakeDaraja("ws_CO_SHOP1")
        r = self.client.post("/api/shop/checkout/",
                             {"product": self.product.id, "quantity": 2, "phone": "0712345678",
                              "email": "buyer@example.co.ke", "name": "Buyer"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["amount_ksh"], 1600)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/api/payments/daraja/callback/",
                             callback_payload(checkout_id="ws_CO_SHOP1"), format="json")
        order = Order.objects.get()
        self.assertEqual(order.status, Order.Status.PAID)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)

    def test_inactive_product_rejected(self):
        self.product.is_active = False
        self.product.save()
        with patch("apps.payments.services.get_client", return_value=FakeDaraja()):
            r = self.client.post("/api/shop/checkout/",
                                 {"product": self.product.id, "quantity": 1, "phone": "0712345678"},
                                 format="json")
        self.assertEqual(r.status_code, 422)

    def test_products_public_orders_staff(self):
        self.assertEqual(self.client.get("/api/shop/products/").status_code, 200)
        self.assertIn(self.client.get("/api/shop/orders/").status_code, (401, 403))


class OrderLookupTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.product = Product.objects.create(name="AIK Mug", slug="aik-mug", price_ksh=800, stock=3)

    def test_lookup_requires_matching_phone(self):
        order = Order.objects.create(product=self.product, quantity=1, amount_ksh=800,
                                     phone="254712345678", status=Order.Status.PENDING_PAYMENT)
        ok = self.client.get(f"/api/shop/orders/{order.reference}/", {"phone": "0712345678"})
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertEqual(ok.json()["status"], "pending_payment")
        bad = self.client.get(f"/api/shop/orders/{order.reference}/", {"phone": "0700000000"})
        self.assertEqual(bad.status_code, 404)


class AdvancedShopTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.mug = Product.objects.create(name="Mug", slug="mug", price_ksh=500, stock=10)
        self.tee = Product.objects.create(name="Tee", slug="tee", price_ksh=1200, stock=5)

    def test_discount_and_bundle_checkout(self):
        from unittest.mock import patch
        from .models import Bundle, BundleItem, Discount
        Discount.objects.create(code="WELCOME10", kind="percent", value=10)
        bundle = Bundle.objects.create(name="Starter pack", slug="starter-pack")
        BundleItem.objects.create(bundle=bundle, product=self.mug, quantity=1)
        BundleItem.objects.create(bundle=bundle, product=self.tee, quantity=1)
        with patch("apps.payments.services.get_client", return_value=FakeDaraja("ws_CO_B1")):
            r = self.client.post("/api/shop/checkout/",
                                 {"bundle": bundle.id, "quantity": 1, "discount_code": "WELCOME10",
                                  "phone": "0712345678", "email": "b@x.co.ke"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["amount_ksh"], 1530)  # (500+1200) -10%
        self.assertEqual(r.json()["discount_amount_ksh"], 170)

    def test_discount_min_spend_rejected(self):
        from .models import Discount
        Discount.objects.create(code="BIG", kind="fixed", value=100, min_spend_ksh=5000)
        r = self.client.post("/api/shop/checkout/",
                             {"product": self.mug.id, "discount_code": "BIG", "phone": "0712345678"}, format="json")
        self.assertEqual(r.status_code, 422)

    def test_review_verified_and_order_notify(self):
        from django.contrib.auth import get_user_model
        from apps.notifications.models import Notification
        from .models import Order
        order = Order.objects.create(product=self.mug, quantity=1, amount_ksh=500,
                                     phone="254712345678", email="buyer@x.co.ke", status=Order.Status.PAID)
        r = self.client.post("/api/shop/reviews/",
                             {"product": self.mug.id, "author_name": "Buyer", "rating": 5,
                              "comment": "Great mug", "email": "buyer@x.co.ke"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.json()["is_verified_purchase"])
        staff = get_user_model().objects.create_superuser("shopboss", "s@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=staff)
        c.patch(f"/api/shop/orders/{order.id}/",
                {"status": "shipped", "shipment_carrier": "CourierCo", "shipment_tracking_code": "TRK99"}, format="json")
        notified = c.post(f"/api/shop/orders/{order.id}/notify/", {"message": "On its way!"}, format="json")
        self.assertEqual(notified.status_code, 200)
        self.assertTrue(Notification.objects.filter(related_ref=f"order:{order.reference}").exists())


class SlugDetailTests(TestCase):
    def test_product_by_slug(self):
        p = Product.objects.create(name="Cap", slug="aik-cap", price_ksh=700, stock=3)
        r = self.client.get(f"/api/shop/products/{p.slug}/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["slug"], "aik-cap")


class CartCheckoutTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.product = Product.objects.create(name="AIK T-shirt", slug="aik-tshirt", price_ksh=800, stock=5)

    def test_cart_single_payment_and_stock(self):
        from unittest.mock import patch
        from apps.payments.tests import FakeDaraja, callback_payload
        with patch("apps.payments.services.get_client", return_value=FakeDaraja("ws_CO_CART1")):
            r = self.client.post("/api/shop/checkout-cart/",
                                 {"items": [{"product": self.product.id, "quantity": 2}],
                                  "phone": "0712345678", "email": "cart@x.co.ke"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["amount_ksh"], 1600)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/api/payments/daraja/callback/",
                             callback_payload(checkout_id="ws_CO_CART1"), format="json")
        order = Order.objects.get()
        self.assertEqual(order.status, Order.Status.PAID)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)

    def test_order_history_lookup(self):
        Order.objects.create(product=self.product, quantity=1, amount_ksh=800,
                             phone="254712345678", email="hist@x.co.ke", status=Order.Status.SHIPPED,
                             shipment_carrier="CourierCo", shipment_tracking_code="TRK1")
        r = self.client.get("/api/shop/order-history/", {"email": "hist@x.co.ke", "phone": "0712345678"})
        self.assertEqual(r.status_code, 404)  # path is /history/ under shop prefix
        r = self.client.get("/api/shop/history/", {"email": "hist@x.co.ke", "phone": "0712345678"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["results"][0]["shipment_tracking_code"], "TRK1")
        self.assertEqual(r.json()["results"][0]["progress_step"], 3)
