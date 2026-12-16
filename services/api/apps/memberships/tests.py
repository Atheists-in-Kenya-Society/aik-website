from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.payments.models import Payment
from apps.payments.tests import FakeDaraja, callback_payload

from .models import Member


class MembershipFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        # Membership payments use a distinct checkout id
        self.fake = FakeDaraja("ws_CO_MEM1")

    def apply_payload(self, **over):
        data = {"full_name": "Jane Wanjiru", "email": "jane@example.co.ke",
                "phone": "0712345678", "county": "Nairobi", "membership_type": "individual",
                "citizen_18_confirmed": True, "terms_accepted": True}
        data.update(over)
        return data

    @patch("apps.payments.services.get_client")
    def test_apply_then_callback_activates_member(self, mock_get):
        mock_get.return_value = self.fake
        r = self.client.post("/api/memberships/apply/", self.apply_payload(), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertTrue(body["member_ref"].startswith("AIK-"))
        self.assertEqual(Payment.objects.get().status, Payment.Status.PENDING)

        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/api/payments/daraja/callback/",
                             callback_payload(checkout_id="ws_CO_MEM1"), format="json")
        member = Member.objects.get(member_ref=body["member_ref"])
        self.assertEqual(member.status, Member.Status.ACTIVE)
        self.assertIsNotNone(member.expiry_date)
        self.assertTrue(Notification.objects.filter(recipient__contains="jane@").exists())

    def test_apply_requires_terms_and_eligibility(self):
        r = self.client.post("/api/memberships/apply/",
                             self.apply_payload(terms_accepted=False), format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/memberships/apply/",
                             self.apply_payload(citizen_18_confirmed=False), format="json")
        self.assertEqual(r.status_code, 400)

    def test_draft_roundtrip(self):
        r = self.client.post("/api/memberships/draft/", {"full_name": "Partial"}, format="json")
        self.assertEqual(r.status_code, 201)
        draft_id = r.json()["draft_id"]
        r = self.client.post("/api/memberships/draft/",
                             {"draft_id": draft_id, "phone": "0712345678"}, format="json")
        member = Member.objects.get(id=draft_id)
        self.assertEqual(member.draft_data["phone"], "0712345678")
        self.assertEqual(member.draft_data["full_name"], "Partial")


class PortalAndStaffTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_register_account_me_and_staff_guards(self):
        r = self.client.post("/api/memberships/register-account/",
                             {"username": "jane", "password": "Tr7!vortex-Atlas-99",
                              "email": "jane@example.co.ke", "full_name": "Jane"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        token = r.json()["token"]
        authed = APIClient()
        authed.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        me = authed.get("/api/memberships/me/")
        self.assertTrue(me.json()["has_profile"])
        self.assertEqual(authed.get("/api/memberships/me/receipts/").json()["results"], [])
        # staff endpoints reject non-staff
        self.assertIn(self.client.get("/api/memberships/").status_code, (401, 403))
        self.assertIn(authed.get("/api/memberships/export/").status_code, (401, 403))

    @patch("apps.payments.services.get_client")
    def test_renew_extends_active_membership(self, mock_get):
        from django.contrib.auth import get_user_model
        from django.utils import timezone
        import datetime
        mock_get.return_value = FakeDaraja("ws_CO_RENEW1")
        user = get_user_model().objects.create_user("member1", "m@x.co.ke", "secret123")
        member = Member.objects.create(
            user=user, member_ref="AIK-2026-ABCD1234", full_name="Jane Wanjiru",
            email="jane@example.co.ke", phone="254712345678", status=Member.Status.ACTIVE,
            joined_date=timezone.localdate(), expiry_date=timezone.localdate() + datetime.timedelta(days=10))
        old_expiry = member.expiry_date
        authed = APIClient()
        authed.force_authenticate(user=user)
        FakeDaraja.checkout_id = "ws_CO_RENEW1"
        r = authed.post("/api/memberships/me/renew/", {}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/api/payments/daraja/callback/",
                             callback_payload(checkout_id="ws_CO_RENEW1"), format="json")
        member.refresh_from_db()
        self.assertGreater(member.expiry_date, old_expiry)

    def test_staff_status_update_and_export(self):
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("boss", "b@x.co.ke", "secret123")
        member = Member.objects.create(member_ref="AIK-2026-XYZ", full_name="Staff Test",
                                       email="s@x.co.ke", phone="254700000000", status=Member.Status.ACTIVE)
        authed = APIClient()
        authed.force_authenticate(user=staff)
        r = authed.patch(f"/api/memberships/{member.id}/status/", {"status": "suspended"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        member.refresh_from_db()
        self.assertEqual(member.status, Member.Status.SUSPENDED)
        csv_resp = authed.get("/api/memberships/export/")
        self.assertIn(b"AIK-2026-XYZ", csv_resp.content)

    def test_renewal_reminders_and_expiry(self):
        from django.utils import timezone
        import datetime
        from . import services as ms
        Member.objects.create(member_ref="AIK-2026-REM1", full_name="Soon", email="s@x.co.ke",
                              phone="254712345678", status=Member.Status.ACTIVE,
                              expiry_date=timezone.localdate() + datetime.timedelta(days=5))
        Member.objects.create(member_ref="AIK-2026-OLD1", full_name="Old", email="o@x.co.ke",
                              phone="254712345679", status=Member.Status.ACTIVE,
                              expiry_date=timezone.localdate() - datetime.timedelta(days=2))
        counts = ms.send_renewal_reminders()
        self.assertEqual(counts["expired"], 1)
        self.assertEqual(counts["reminded"], 1)
        self.assertEqual(ms.send_renewal_reminders()["reminded"], 0)  # deduped


class AutoLinkTests(TestCase):
    def test_me_autolinks_member_by_email(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient as AC
        Member.objects.create(email="linkme@example.co.ke", full_name="Link Me",
                              phone="254712345678", status=Member.Status.ACTIVE,
                              member_ref="AIK-2026-LINK1")
        user = get_user_model().objects.create_user("linkme", "linkme@example.co.ke", "secret123")
        c = AC(); c.force_authenticate(user=user)
        r = c.get("/api/memberships/me/")
        self.assertTrue(r.json()["has_profile"], r.content)
        self.assertEqual(r.json()["member"]["member_ref"], "AIK-2026-LINK1")


class FeesEndpointTests(TestCase):
    def test_public_fees(self):
        r = self.client.get("/api/memberships/fees/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("individual", r.json()["fees_ksh"])


class RoleTitleTests(TestCase):
    def test_staff_sets_role_title(self):
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("rtboss", "rt@x.co.ke", "password12345")
        member = Member.objects.create(member_ref="AIK-2026-RT1", full_name="Role Person",
                                       email="r@x.co.ke", phone="254700000000", status=Member.Status.ACTIVE)
        c = APIClient(); c.force_authenticate(user=staff)
        r = c.patch(f"/api/memberships/{member.id}/status/",
                    {"role_title": "Media Lead", "membership_type": "student"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        member.refresh_from_db()
        self.assertEqual(member.role_title, "Media Lead")
        self.assertEqual(member.membership_type, "student")


class PortalHubTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        self.user = get_user_model().objects.create_user("hub", "hub@example.co.ke", "password12345")
        self.member = Member.objects.create(
            user=self.user, member_ref="AIK-2026-HUB1", full_name="Hub User",
            email="hub@example.co.ke", phone="254712345678", status=Member.Status.ACTIVE)
        self.authed = APIClient(); self.authed.force_authenticate(user=self.user)

    def test_portal_orders_notifications_activity_enquiries(self):
        from apps.notifications.models import Notification
        from apps.shop.models import Order, Product
        from apps.content.models import Enquiry, Article
        from django.utils import timezone
        product = Product.objects.create(name="Cap", slug="cap", price_ksh=700, stock=3)
        Order.objects.create(product=product, quantity=1, amount_ksh=700, phone="254712345678",
                             email="hub@example.co.ke", status=Order.Status.SHIPPED,
                             shipment_tracking_code="TRK-HUB1")
        Notification.objects.create(channel="email", recipient="hub@example.co.ke",
                                    subject="Receipt", body="Thanks", status="sent")
        Article.objects.create(title="Fresh", slug="fresh", body="b", category="blog",
                               is_published=True, published_at=timezone.now())
        eq = Enquiry.objects.create(type="contact", name="Hub User", email="hub@example.co.ke",
                                    subject="Question", message="Hello?")
        orders = self.authed.get("/api/memberships/me/orders/")
        self.assertEqual(orders.status_code, 200, orders.content)
        self.assertEqual(orders.json()["results"][0]["shipment_tracking_code"], "TRK-HUB1")
        notifs = self.authed.get("/api/memberships/me/notifications/")
        self.assertEqual(notifs.json()["results"][0]["subject"], "Receipt")
        activity = self.authed.get("/api/memberships/me/activity/")
        self.assertEqual(activity.json()["articles"][0]["slug"], "fresh")
        enqs = self.authed.get("/api/memberships/me/enquiries/")
        self.assertEqual(enqs.json()["results"][0]["id"], eq.id)
        reply = self.authed.post(f"/api/memberships/me/enquiries/{eq.id}/reply/",
                                 {"body": "Following up on my question"}, format="json")
        self.assertEqual(reply.status_code, 201, reply.content)

    def test_underage_dob_rejected(self):
        import datetime
        payload = {"full_name": "Young Person", "email": "young@x.co.ke", "phone": "0712000999",
                   "membership_type": "individual", "citizen_18_confirmed": True, "terms_accepted": True,
                   "date_of_birth": str(datetime.date.today().replace(year=datetime.date.today().year - 15)),
                   "gender": "female"}
        r = APIClient().post("/api/memberships/apply/", payload, format="json")
        self.assertEqual(r.status_code, 400, r.content)


class EnquiryAttachmentTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.SimpleUploadedFile = SimpleUploadedFile
        self.user = get_user_model().objects.create_user("attmember", "att@x.co.ke", "password12345")
        self.member = Member.objects.create(
            user=self.user, member_ref="AIK-ATT1", full_name="Att Member",
            email="att@x.co.ke", phone="254712345679", status=Member.Status.ACTIVE)
        from apps.content.models import Enquiry
        self.enquiry = Enquiry.objects.create(
            type="contact", name="Att Member", email="att@x.co.ke",
            subject="Docs", message="See attached")
        self.authed = APIClient()
        self.authed.force_authenticate(user=self.user)

    def test_member_reply_with_pdf_document(self):
        pdf = self.SimpleUploadedFile("statement.pdf", b"%PDF-1.4 fake-but-magic-ok", content_type="application/pdf")
        r = self.authed.post(f"/api/memberships/me/enquiries/{self.enquiry.id}/reply/",
                             {"body": "Attached", "attachment": pdf}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        from apps.content.models import EnquiryMessage
        msg = EnquiryMessage.objects.get(id=r.json()["id"])
        self.assertTrue(msg.attachment)
        listing = self.authed.get("/api/memberships/me/enquiries/")
        thread = listing.json()["results"][0]["thread_messages"]
        self.assertTrue(thread[-1]["attachment_url"])
        self.assertEqual(thread[-1]["attachment_name"], "statement.pdf")

    def test_member_reply_rejects_executable(self):
        exe = self.SimpleUploadedFile("evil.exe", b"MZ bytes", content_type="application/octet-stream")
        r = self.authed.post(f"/api/memberships/me/enquiries/{self.enquiry.id}/reply/",
                             {"body": "hi", "attachment": exe}, format="multipart")
        self.assertEqual(r.status_code, 422, r.content)
