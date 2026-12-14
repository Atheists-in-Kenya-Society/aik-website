from unittest.mock import patch

from django.test import TestCase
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
