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
