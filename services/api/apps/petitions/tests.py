from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.notifications.models import Notification

from . import services
from .models import Petition, Signature


@override_settings(OTP_TTL_MINUTES=10)
class PetitionFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.petition = Petition.objects.create(
            title="Protect FoRB in schools", slug="forb-schools", summary="S",
            the_ask="Amend the policy", target_authority="Ministry of Education",
            goal_count=100, status=Petition.Status.LIVE)

    def _otp(self, phone="0712345678"):
        services.request_otp("phone", phone)
        # code is random: read the challenge hash cannot invert — instead patch randbelow in a fresh request
        return None

    def test_sign_verify_dedupe_withdraw(self):
        from unittest.mock import patch
        with patch("apps.petitions.services.secrets.randbelow", return_value=123456):
            services.request_otp("phone", "0712345678")
        sig, token = services.sign_petition(
            self.petition, full_name="Jane Wanjiru", id_number="12345678",
            phone="0712345678", otp_code="123456")
        self.assertTrue(sig.phone_verified)
        self.assertEqual(sig.id_last4, "5678")
        self.assertNotIn("12345678", sig.id_hash)
        self.assertEqual(self.petition.live_signature_count, 1)

        with patch("apps.petitions.services.secrets.randbelow", return_value=222222):
            services.request_otp("phone", "0712345678")
        with self.assertRaises(ValueError):  # same ID again
            services.sign_petition(self.petition, full_name="Jane Wanjiru", id_number="12345678",
                                   phone="0712345678", otp_code="222222")

        services.withdraw_signature(self.petition, token)
        self.assertEqual(self.petition.live_signature_count, 0)

    def test_sign_requires_valid_otp_and_live(self):
        with self.assertRaises(ValueError):
            services.sign_petition(self.petition, full_name="Jane W", id_number="12345678",
                                   phone="0712345678", otp_code="000000")
        draft = Petition.objects.create(title="Draft", slug="draft-p", summary="S", the_ask="A",
                                        target_authority="X", status=Petition.Status.DRAFT)
        with self.assertRaises(ValueError):
            services.sign_petition(draft, full_name="Jane W", id_number="12345678",
                                   phone="0712345678", otp_code="123456")

    def test_api_masked_signature_serializer(self):
        from unittest.mock import patch
        with patch("apps.petitions.services.secrets.randbelow", return_value=654321):
            services.request_otp("email", "signer@example.co.ke")
        r = self.client.post("/api/petitions/petitions/forb-schools/sign/",
                             {"full_name": "Otieno O", "id_number": "87654321",
                              "email": "signer@example.co.ke", "otp_code": "654321"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIn("withdraw_token", r.json())
        # raw ID must appear nowhere in DB rows
        sig = Signature.objects.get()
        self.assertNotIn("87654321", sig.id_hash)


class AttachmentTests(TestCase):
    def test_officer_uploads_attachment_public_sees_it(self):
        from django.contrib.auth import get_user_model
        from django.contrib.auth.models import Group
        from django.core.files.uploadedfile import SimpleUploadedFile
        officer = get_user_model().objects.create_user("officer", "o@x.co.ke", "secret123")
        g, _ = Group.objects.get_or_create(name="Petitions Officer")
        officer.groups.add(g)
        c = APIClient(); c.force_authenticate(user=officer)
        petition = Petition.objects.create(title="Brief petition", slug="brief-p",
                                           summary="S", the_ask="A", target_authority="X",
                                           status=Petition.Status.LIVE)
        f = SimpleUploadedFile("brief.pdf", b"%PDF-1.4 fake", content_type="application/pdf")
        r = c.post("/api/petitions/petitions/brief-p/attachments/",
                   {"title": "Legal brief", "kind": "document", "file": f}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        listed = self.client.get("/api/petitions/petitions/brief-p/attachments/")
        self.assertEqual(listed.status_code, 200, listed.content)
        self.assertEqual(listed.json()[0]["title"], "Legal brief")
        detail = self.client.get("/api/petitions/petitions/brief-p/")
        self.assertEqual(detail.json()["attachments"][0]["kind"], "document")
        anon = APIClient().post("/api/petitions/petitions/brief-p/attachments/",
                                {"title": "Nope", "kind": "link", "external_url": "https://x.example"},
                                format="json")
        self.assertIn(anon.status_code, (401, 403))


class ImportAndAnalyticsTests(TestCase):
    def setUp(self):
        self.petition = Petition.objects.create(
            title="Base petition", slug="base-petition", summary="S", the_ask="A",
            target_authority="X", goal_count=100, status=Petition.Status.LIVE)

    def test_csv_import_preview_and_create(self):
        import io
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("imp", "i@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=staff)
        csv_data = ("Title,Summary,The Ask,Target,Goal\n"
                    "Clean Water,Clean water for all,Drill boreholes,County Govt,5000\n"
                    "Broken,,Ask something,X,10\n")
        from django.core.files.uploadedfile import SimpleUploadedFile
        up = SimpleUploadedFile("petitions.csv", csv_data.encode(), content_type="text/csv")
        preview = c.post("/api/petitions/import/?preview=1", {"file": up}, format="multipart")
        self.assertEqual(preview.status_code, 200, preview.content)
        self.assertEqual(preview.json()["valid"], 1)
        up2 = SimpleUploadedFile("petitions.csv", csv_data.encode(), content_type="text/csv")
        created = c.post("/api/petitions/import/", {"file": up2}, format="multipart")
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(len(created.json()["created"]), 1)
        self.assertEqual(Petition.objects.get(slug="clean-water").status, Petition.Status.DRAFT)

    def test_analytics_endpoint(self):
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("ana", "a@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=staff)
        r = c.get(f"/api/petitions/petitions/{self.petition.slug}/analytics/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.json()["daily"]["labels"]), 30)


class PetitionUpdateTests(TestCase):
    def setUp(self):
        self.petition = Petition.objects.create(
            title="Base petition", slug="base-petition", summary="S", the_ask="A",
            target_authority="X", goal_count=100, status=Petition.Status.LIVE)

    def test_staff_posts_update_and_public_lists(self):
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("upd", "u@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=staff)
        r = c.post(f"/api/petitions/petitions/{self.petition.slug}/updates/",
                   {"title": "Good hearing", "body": "The committee heard us today."}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        listed = self.client.get(f"/api/petitions/petitions/{self.petition.slug}/updates/")
        self.assertEqual(listed.json()[0]["title"], "Good hearing")
