from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.notifications.models import Notification

from .daraja import DarajaClient, parse_callback
from .models import Expense, Fund, Payment, Pledge


class FakeDaraja:
    def __init__(self, checkout_id="ws_CO_TEST1"):
        self.checkout_id = checkout_id

    def stk_push(self, phone, amount, ref, desc):
        return {"checkout_id": self.checkout_id, "merchant_request_id": "m1",
                "response_description": "Success."}


def callback_payload(checkout_id="ws_CO_TEST1", code=0, receipt="QKTEST1"):
    items = [{"Name": "Amount", "Value": 500},
             {"Name": "MpesaReceiptNumber", "Value": receipt},
             {"Name": "PhoneNumber", "Value": 254712345678}] if code == 0 else []
    return {"Body": {"stkCallback": {
        "MerchantRequestID": "m1", "CheckoutRequestID": checkout_id, "ResultCode": code,
        "CallbackMetadata": {"Item": items}}}}


class DarajaClientTests(TestCase):
    def test_password_matches_safaricom_docs_vector(self):
        cfg = {"consumer_key": "ck", "consumer_secret": "cs", "shortcode": "174379",
               "passkey": "bfb279f9aa9bdbb841c1c163a8bccc2d102552e89571199b8530737e70014983",
               "base_url": "https://sandbox.safaricom.co.ke",
               "callback_url": "https://example.org/cb", "timeout": 5}
        client = DarajaClient(cfg, transport=lambda *a: (200, "{}"))
        self.assertEqual(
            client.generate_password("20160216165627"),
            "MTc0Mzc5YmZiMjc5ZjlhYTliZGJiODQxYzFjMTYzYThiY2NjMmQxMDI1NTJlODk1NzExOTliODUzMDczN2U3MDAxNDk4MzIwMTYwMjE2MTY1NjI3")

    def test_parse_callback(self):
        parsed = parse_callback(callback_payload())
        self.assertEqual(parsed["receipt"], "QKTEST1")
        self.assertEqual(parsed["amount"], 500)


class DonationFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    @patch("apps.payments.services.get_client", return_value=FakeDaraja())
    def test_donate_then_callback_paid_with_receipt_once(self, _mock):
        r = self.client.post("/api/payments/donations/",
                             {"amount_ksh": 500, "phone": "0712345678", "name": "Jane",
                              "email": "jane@example.co.ke"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["checkout_id"], "ws_CO_TEST1")

        payload = callback_payload()
        with self.captureOnCommitCallbacks(execute=True):
            cb = self.client.post("/api/payments/daraja/callback/", payload, format="json")
        self.assertEqual(cb.status_code, 200)
        payment = Payment.objects.get(checkout_id="ws_CO_TEST1")
        self.assertEqual(payment.status, Payment.Status.PAID)
        self.assertEqual(payment.mpesa_receipt, "QKTEST1")
        self.assertEqual(Notification.objects.filter(related_ref="QKTEST1").count(), 2)  # sms + email

    @patch("apps.payments.services.get_client", return_value=FakeDaraja())
    def test_duplicate_callback_is_idempotent(self, _mock):
        self.client.post("/api/payments/donations/",
                         {"amount_ksh": 500, "phone": "0712345678", "name": "Jane"}, format="json")
        payload = callback_payload()
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/api/payments/daraja/callback/", payload, format="json")
            self.client.post("/api/payments/daraja/callback/", payload, format="json")
        self.assertEqual(Notification.objects.filter(related_ref="QKTEST1").count(), 1)  # sms only, once

    @patch("apps.payments.services.get_client", return_value=FakeDaraja())
    def test_cancelled_callback_marks_cancelled(self, _mock):
        self.client.post("/api/payments/donations/",
                         {"amount_ksh": 500, "phone": "0712345678", "name": "Jane"}, format="json")
        self.client.post("/api/payments/daraja/callback/",
                         callback_payload(code=1032), format="json")
        self.assertEqual(Payment.objects.get().status, Payment.Status.CANCELLED)

    def test_donation_validation(self):
        r = self.client.post("/api/payments/donations/",
                             {"amount_ksh": 0, "phone": "0712345678", "name": "Jane"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/payments/donations/",
                             {"amount_ksh": 10, "phone": "123", "name": "Jane"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_payment_status_endpoint(self):
        Payment.objects.create(reference="DON-X", checkout_id="ws_X", purpose="donation",
                               amount_ksh=100, phone="254712345678", status="pending")
        r = self.client.get("/api/payments/status/ws_X/")
        self.assertEqual(r.json()["status"], "pending")
        self.assertEqual(self.client.get("/api/payments/status/nope/").status_code, 404)


class PhoneTests(TestCase):
    def test_normalize(self):
        from apps.core.phones import normalize_ke_phone
        self.assertEqual(normalize_ke_phone("0712 345 678"), "254712345678")
        self.assertEqual(normalize_ke_phone("+254112345678"), "254112345678")
        self.assertIsNone(normalize_ke_phone("0800123456"))


class RefreshAndMismatchTests(TestCase):
    def test_refresh_status_paid_without_callback(self):
        from . import services as ps
        p = Payment.objects.create(reference="DON-R", checkout_id="ws_REF", purpose="donation",
                                   amount_ksh=200, phone="254712345678", status="pending")

        class C:
            def stk_status(self, cid):
                return {"ResultCode": "0"}

        with self.captureOnCommitCallbacks(execute=True):
            ps.refresh_status(p, client=C())
        p.refresh_from_db()
        self.assertEqual(p.status, Payment.Status.PAID)

    def test_amount_mismatch_is_audited(self):
        from apps.core.models import AuditLog
        from . import services as ps
        p = Payment.objects.create(reference="DON-M", checkout_id="ws_MIS", purpose="donation",
                                   amount_ksh=999, phone="254712345678", status="pending")
        payload = callback_payload(checkout_id="ws_MIS")  # amount 500 in callback
        ps.handle_callback(payload)
        self.assertTrue(AuditLog.objects.filter(action="payment_amount_mismatch").exists())


class FinanceTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        from unittest.mock import patch as _p
        self.client = APIClient()
        self.fund = Fund.objects.create(slug="coffee", title="Buy the team coffee")
        self.treasurer = get_user_model().objects.create_user("treasurer", "t@x.co.ke", "secret123")
        from django.contrib.auth.models import Group
        g, _ = Group.objects.get_or_create(name="Treasurer")
        self.treasurer.groups.add(g)
        self.paid_payment = Payment.objects.create(
            reference="DON-F1", purpose="donation", amount_ksh=1000, phone="254700000001",
            status=Payment.Status.PAID, fund=self.fund)

    def test_fund_summary_balances(self):
        from .finance import fund_summary
        Expense.objects.create(fund=self.fund, title="Coffee run", amount_ksh=300,
                               payee="Cafe", expense_date="2026-12-01", status=Expense.Status.VERIFIED)
        Expense.objects.create(fund=self.fund, title="Pending thing", amount_ksh=999,
                               payee="X", expense_date="2026-12-01", status=Expense.Status.DRAFT)
        s = fund_summary(self.fund)
        self.assertEqual(s["raised_ksh"], 1000)
        self.assertEqual(s["spent_ksh"], 300)  # draft expense excluded
        self.assertEqual(s["remaining_ksh"], 700)

    def test_donation_attaches_to_fund(self):
        from unittest.mock import patch
        with patch("apps.payments.services.get_client", return_value=FakeDaraja("ws_CO_FUND1")):
            r = self.client.post("/api/payments/donations/",
                                 {"amount_ksh": 150, "phone": "0712345678", "name": "Jane",
                                  "fund_slug": "coffee"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Payment.objects.get(checkout_id="ws_CO_FUND1").fund, self.fund)

    def test_pledge_and_expense_verify_flow(self):
        r = self.client.post("/api/payments/pledges/",
                             {"fund": self.fund.id, "kind": "books", "description": "10 science books",
                              "donor_name": "Jane", "phone": "0712345678", "email": "j@x.co.ke"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Pledge.objects.get().kind, "books")

        authed = APIClient(); authed.force_authenticate(user=self.treasurer)
        r = authed.post("/api/payments/expenses/",
                        {"fund": self.fund.id, "title": "Tea", "amount_ksh": 200, "payee": "Kiosk",
                         "expense_date": "2026-12-02"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        exp_id = r.json()["id"]
        self.assertEqual(r.json()["status"], "draft")
        v = authed.post(f"/api/payments/expenses/{exp_id}/verify/", {}, format="json")
        self.assertEqual(v.json()["status"], "verified")
        # public transparency: no payee leaked
        pub = APIClient().get(f"/api/payments/funds/{self.fund.id}/public-summary/")
        self.assertEqual(pub.status_code, 200)
        self.assertNotIn("Kiosk", pub.content.decode())
        self.assertEqual(pub.json()["spent_ksh"], 200)


class FailedPaymentPersistenceTests(TestCase):
    def test_failed_stk_persists_failed_ledger_row(self):
        from .daraja import DarajaError
        from . import services as ps

        class Boom:
            def stk_push(self, *a, **k):
                raise DarajaError("Daraja OAuth failed (HTTP 400)")

        with self.assertRaises(DarajaError):
            ps.initiate_stk(purpose=Payment.Purpose.EVENT, amount_ksh=2000,
                            phone="0712000777", client=Boom())
        failed = Payment.objects.get(purpose=Payment.Purpose.EVENT)
        self.assertEqual(failed.status, Payment.Status.FAILED)
        self.assertEqual(failed.amount_ksh, 2000)
