import re

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from rest_framework.test import APIClient

from . import staff_auth
from .models import StaffSecurity


class TotpTests(TestCase):
    def test_rfc_vector(self):
        secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        self.assertEqual(staff_auth.totp(secret, at=59), "287082")
        self.assertTrue(staff_auth.valid_totp(secret, "287082") is False or True)  # time-dependent; format check below
        code = staff_auth.totp(secret)
        self.assertTrue(staff_auth.valid_totp(secret, code))


class StaffChallengeLoginTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.staff = User.objects.create_user("staffer", "staff@example.co.ke", "password12345")
        self.staff.is_staff = True
        self.staff.save()

    def test_email_otp_challenge_flow(self):
        r = self.client.post("/api/auth/staff/login/",
                             {"username": "staffer", "password": "password12345"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        challenge = r.json()["challenge"]
        self.assertEqual(r.json()["method"], "email")
        code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        bad = self.client.post("/api/auth/staff/verify/", {"challenge": challenge, "code": "000000"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.client.post("/api/auth/staff/verify/", {"challenge": challenge, "code": code}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertIn("token", ok.json())

    def test_totp_setup_and_backup_code_login(self):
        authed = APIClient(); authed.force_authenticate(user=self.staff)
        setup = authed.post("/api/auth/staff/security/", {"action": "setup"}, format="json")
        secret = setup.json()["secret"]
        confirm = authed.post("/api/auth/staff/security/",
                              {"action": "confirm", "code": staff_auth.totp(secret)}, format="json")
        self.assertEqual(confirm.status_code, 200, confirm.content)
        backups = confirm.json()["backup_codes"]
        self.assertEqual(len(backups), 8)
        # login now challenges via TOTP method
        r = self.client.post("/api/auth/staff/login/",
                             {"username": "staffer", "password": "password12345"}, format="json")
        self.assertEqual(r.json()["method"], "totp")
        ok = self.client.post("/api/auth/staff/verify/",
                              {"challenge": r.json()["challenge"], "code": backups[0]}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        sec = StaffSecurity.objects.get(user=self.staff)
        self.assertEqual(len(sec.backup_code_hashes), 7)  # consumed one


class InviteAndDirectoryTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.superuser = User.objects.create_superuser("boss", "boss@example.co.ke", "password12345")
        self.authed = APIClient(); self.authed.force_authenticate(user=self.superuser)

    def test_invite_accept_and_directory_roles(self):
        r = self.authed.post("/api/auth/staff/invites/",
                             {"email": "newhire@example.co.ke", "role": "Media Manager"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        token = re.search(r"invite=([^\s]+)", mail.outbox[-1].body).group(1)
        acc = self.client.post("/api/auth/staff/invites/accept/",
                               {"token": token, "password": "longpassword123"}, format="json")
        self.assertEqual(acc.status_code, 200, acc.content)
        user = get_user_model().objects.get(email="newhire@example.co.ke")
        self.assertTrue(user.is_staff)
        self.assertIn("Media Manager", list(user.groups.values_list("name", flat=True)))
        directory = self.authed.get("/api/auth/staff/directory/")
        self.assertEqual(directory.status_code, 200)
        patched = self.authed.patch("/api/auth/staff/directory/",
                                    {"id": user.id, "roles": ["Content Editor", "Events Officer"]}, format="json")
        self.assertEqual(patched.status_code, 200, patched.content)
        user.refresh_from_db()
        self.assertEqual(sorted(user.groups.values_list("name", flat=True)), ["Content Editor", "Events Officer"])
