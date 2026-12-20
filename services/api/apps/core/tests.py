import re

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from . import staff_auth
from .models import StaffSecurity


class TotpTests(TestCase):
    def test_rfc_vector(self):
        secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        self.assertEqual(staff_auth.totp(secret, at=59), "287082")
        self.assertTrue(staff_auth.valid_totp(secret, staff_auth.totp(secret)))


class StaffChallengeLoginTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.staff = User.objects.create_user("staffer", "staff@example.co.ke", "password12345")
        self.staff.is_staff = True
        self.staff.save()

    def test_email_otp_challenge_flow(self):
        r = self.client.post("/api/auth/staff/", {"username": "staffer", "password": "password12345"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        challenge = r.json()["challenge"]
        code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        ok = self.client.post("/api/auth/staff/verify/", {"challenge": challenge, "code": code}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertIn("token", ok.json())
        sec = StaffSecurity.objects.get(user=self.staff)
        self.assertTrue(sec.email_verified)

    def test_totp_setup_backup_and_login(self):
        authed = APIClient(); authed.force_authenticate(user=self.staff)
        setup = authed.post("/api/auth/staff/security/", {"action": "setup"}, format="json")
        secret = setup.json()["secret"]
        confirm = authed.post("/api/auth/staff/security/",
                              {"action": "confirm", "code": staff_auth.totp(secret)}, format="json")
        self.assertEqual(confirm.status_code, 200, confirm.content)
        backups = confirm.json()["backup_codes"]
        self.assertEqual(len(backups), 8)
        r = self.client.post("/api/auth/staff/", {"username": "staffer", "password": "password12345"}, format="json")
        self.assertEqual(r.json()["method"], "totp")
        ok = self.client.post("/api/auth/staff/verify/",
                              {"challenge": r.json()["challenge"], "code": backups[0]}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        sec = StaffSecurity.objects.get(user=self.staff)
        self.assertEqual(len(sec.backup_code_hashes), 7)


class InviteDirectoryRoleTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.superuser = User.objects.create_superuser("boss", "boss@example.co.ke", "password12345")
        self.authed = APIClient(); self.authed.force_authenticate(user=self.superuser)

    def test_invite_forces_2fa_setup(self):
        r = self.authed.post("/api/auth/staff/invites/",
                             {"email": "newhire@example.co.ke", "role": "Media Manager"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        token = re.search(r"invite=([^\s]+)", mail.outbox[-1].body).group(1)
        acc = self.client.post("/api/auth/staff/invites/accept/",
                               {"token": token, "password": "longpassword123"}, format="json")
        self.assertEqual(acc.status_code, 200, acc.content)
        user = get_user_model().objects.get(email="newhire@example.co.ke")
        sec, _ = StaffSecurity.objects.get_or_create(user=user)
        self.assertTrue(sec.must_setup_2fa)
        self.assertFalse(sec.email_verified)

    def test_directory_roles_and_policy_sync(self):
        user = get_user_model().objects.create_user("dir1", "d@x.co.ke", "password12345")
        user.is_staff = True; user.save()
        patched = self.authed.patch("/api/auth/staff/directory/",
                                    {"id": user.id, "roles": ["Content Editor", "Events Officer"]}, format="json")
        self.assertEqual(patched.status_code, 200, patched.content)
        saved = self.authed.post("/api/auth/staff/roles/",
                                 {"name": "Content Editor",
                                  "matrix": {"content": {"edit": True, "publish": True}, "media": {"view": True}}},
                                 format="json")
        self.assertEqual(saved.status_code, 200, saved.content)
        from .permissions import effective_permissions
        eff = effective_permissions(user)
        self.assertTrue(eff["content"]["edit"])
        self.assertFalse(eff["payments"]["export"])

    def test_site_settings_toggle(self):
        pub = self.client.get("/api/auth/site-settings/public/")
        self.assertIn("registrations_open", pub.json())
        put = self.authed.put("/api/auth/staff/site-settings/",
                              {"toggles": {"shop_open": False}}, format="json")
        self.assertEqual(put.status_code, 200, put.content)
        pub2 = self.client.get("/api/auth/site-settings/public/")
        self.assertFalse(pub2.json()["shop_open"])


class MandatorySetupEnforcementTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.staffer = User.objects.create_user("staffer", "staff@example.co.ke", "password12345")
        self.staffer.is_staff = True
        self.staffer.save()
        self.superuser = User.objects.create_superuser("boss", "boss@example.co.ke", "password12345")

    def test_token_blocked_until_totp_complete(self):
        from rest_framework.authtoken.models import Token
        user = self.staffer
        sec, _ = StaffSecurity.objects.get_or_create(user=user)
        sec.must_setup_2fa = True
        sec.totp_enabled = False
        sec.save()
        token, _ = Token.objects.get_or_create(user=user)
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        blocked = c.get("/api/memberships/")
        self.assertEqual(blocked.status_code, 403, blocked.content)
        self.assertTrue(blocked.json().get("setup_required") or blocked.json().get("detail"))
        # security endpoint remains reachable so setup can be completed
        ok = c.get("/api/auth/staff/security/")
        self.assertEqual(ok.status_code, 200, ok.content)
        sec.must_setup_2fa = False
        sec.save()

    def test_system_info_superuser_only(self):
        boss = self.superuser
        c = APIClient(); c.force_authenticate(user=boss)
        r = c.get("/api/auth/staff/system-info/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("migrations_applied", r.json())


class RoleEnforcementTests(TestCase):
    def setUp(self):
        from django.contrib.auth.models import Group
        User = get_user_model()
        self.limited = User.objects.create_user("limited", "l@x.co.ke", "password12345")
        self.limited.is_staff = True
        self.limited.save()
        g, _ = Group.objects.get_or_create(name="Content Editor")
        self.limited.groups.add(g)
        self.authed = APIClient(); self.authed.force_authenticate(user=self.limited)

    def test_policy_matrix_denies_and_allows(self):
        from .models import RolePolicy
        from .permissions import sync_role_policy, user_can
        policy = RolePolicy.objects.create(name="Content Editor", matrix={"content": {"publish": True}})
        sync_role_policy(policy)
        self.assertTrue(user_can(self.limited, "content", "publish"))
        self.assertFalse(user_can(self.limited, "payments", "export"))
        # export endpoint denied by matrix
        r = self.authed.get("/api/payments/export/")
        self.assertEqual(r.status_code, 403, r.content)

    def test_backup_export_superuser_only(self):
        boss = get_user_model().objects.create_superuser("backupboss", "bb@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=boss)
        r = c.get("/api/auth/staff/backup-export/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("funds", r.json())
        denied = self.authed.get("/api/auth/staff/backup-export/")
        self.assertEqual(denied.status_code, 403)


class SecurityAuditTests(TestCase):
    def test_audit_endpoint_staff_only(self):
        from .models import audit
        staff = get_user_model().objects.create_superuser("audboss", "ab2@x.co.ke", "password12345")
        audit(staff, "staff_2fa_enabled", "audboss")
        c = APIClient(); c.force_authenticate(user=staff)
        r = c.get("/api/auth/staff/security-audit/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(any(e["action"] == "staff_2fa_enabled" for e in r.json()["results"]))
        anon = APIClient().get("/api/auth/staff/security-audit/")
        self.assertIn(anon.status_code, (401, 403))


class ProfileTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            "profiler", "prof@example.co.ke", "password12345")
        self.user.is_staff = True
        self.user.save()
        self.authed = APIClient(); self.authed.force_authenticate(user=self.user)

    def test_profile_get_patch_and_rotate(self):
        r = self.authed.get("/api/auth/staff/profile/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["username"], "profiler")
        self.assertIn("security", r.json())
        p = self.authed.patch("/api/auth/staff/profile/",
                              {"first_name": "Pro", "phone": "+254700000000", "bio": "Media lead"}, format="json")
        self.assertEqual(p.status_code, 200, p.content)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Pro")
        sec = StaffSecurity.objects.get(user=self.user)
        self.assertEqual(sec.phone, "+254700000000")
        self.assertEqual(sec.bio, "Media lead")
        # rotate: old token no longer authenticates, new one does
        from rest_framework.authtoken.models import Token
        old, _ = Token.objects.get_or_create(user=self.user)
        rot = self.authed.post("/api/auth/staff/rotate-token/", {}, format="json")
        self.assertEqual(rot.status_code, 200, rot.content)
        self.assertNotEqual(rot.json()["token"], old.key)
        stale = APIClient(); stale.credentials(HTTP_AUTHORIZATION=f"Token {old.key}")
        self.assertIn(stale.get("/api/memberships/").status_code, (401, 403))


class MandatoryTotpAllStaffTests(TestCase):
    def test_staff_without_totp_blocked_even_without_flag(self):
        from rest_framework.authtoken.models import Token
        user = get_user_model().objects.create_user("nototp", "n@x.co.ke", "password12345")
        user.is_staff = True; user.save()
        StaffSecurity.objects.get_or_create(user=user)  # must_setup_2fa defaults False
        token, _ = Token.objects.get_or_create(user=user)
        c = APIClient(); c.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        blocked = c.get("/api/memberships/")
        self.assertEqual(blocked.status_code, 403, blocked.content)


class ApiDocsLockdownTests(TestCase):
    """Schema/Swagger must never be public — staff (is_staff) only."""

    def setUp(self):
        User = get_user_model()
        self.member = User.objects.create_user("plainmember", "m@x.co.ke", "password12345")
        self.staff = User.objects.create_user("devstaff", "dev@x.co.ke", "password12345")
        self.staff.is_staff = True
        self.staff.save()

    def test_anonymous_blocked(self):
        c = APIClient()
        self.assertIn(c.get("/api/schema/").status_code, (401, 403))
        self.assertIn(c.get("/api/docs/").status_code, (401, 403))

    def test_non_staff_member_blocked(self):
        c = APIClient()
        c.force_authenticate(user=self.member)
        self.assertIn(c.get("/api/schema/").status_code, (401, 403))

    def test_staff_allowed(self):
        c = APIClient()
        c.force_authenticate(user=self.staff)
        self.assertEqual(c.get("/api/schema/").status_code, 200)


class AuthHardeningTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.user = User.objects.create_user("hardening", "hard@example.co.ke", "password12345")

    def test_weak_member_password_rejected(self):
        r = self.client.post("/api/memberships/register-account/",
                             {"username": "weakling", "email": "w@x.co.ke", "password": "12345678"},
                             format="json")
        self.assertEqual(r.status_code, 422, r.content)
        self.assertIn("too weak", r.json()["message"].lower())

    def test_strong_member_password_accepted(self):
        r = self.client.post("/api/memberships/register-account/",
                             {"username": "strongling", "email": "s@x.co.ke",
                              "password": "Tr7!vortex-Atlas-99"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIn("token", r.json())

    def test_logout_invalidates_token(self):
        from rest_framework.authtoken.models import Token
        token, _ = Token.objects.get_or_create(user=self.user)
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.assertEqual(c.get("/api/memberships/me/").status_code, 200)
        out = c.post("/api/auth/logout/", {}, format="json")
        self.assertEqual(out.status_code, 200, out.content)
        self.assertIn(c.get("/api/memberships/me/").status_code, (401, 403))

    def test_expired_token_rejected(self):
        from datetime import timedelta
        from django.utils import timezone
        from rest_framework.authtoken.models import Token
        token, _ = Token.objects.get_or_create(user=self.user)
        Token.objects.filter(pk=token.pk).update(created=timezone.now() - timedelta(days=31))
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.assertIn(c.get("/api/memberships/me/").status_code, (401, 403))

    def test_staff_login_throttled(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        statuses = []
        for _ in range(12):
            statuses.append(self.client.post(
                "/api/auth/staff/", {"username": "nope", "password": "nope12345"}, format="json").status_code)
        self.assertIn(429, statuses, statuses)


class SupabaseStorageTests(TestCase):
    def _storage(self):
        from .supabase_storage import SupabaseStorage
        return SupabaseStorage(bucket="aik-media", supabase_url="https://proj.supabase.co",
                               api_key="test-service-key")

    def test_public_url(self):
        s = self._storage()
        self.assertEqual(
            s.url("tickets/ABC123.png"),
            "https://proj.supabase.co/storage/v1/object/public/aik-media/tickets/ABC123.png")

    def test_save_uploads_with_service_headers_and_creates_bucket_once(self):
        import io
        from unittest import mock
        from django.core.files.base import ContentFile
        calls = []

        class FakeResp:
            status = 200
            def read(self):
                return b"{}"
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        def fake_urlopen(request, timeout=None):
            calls.append(request)
            return FakeResp()

        s = self._storage()
        with mock.patch("apps.core.supabase_storage.urllib.request.urlopen", fake_urlopen):
            self.assertEqual(s._save("hello/world.txt", ContentFile(b"payload")), "hello/world.txt")
            self.assertEqual(s._save("second.txt", ContentFile(b"two")), "second.txt")
        urls = [c.full_url for c in calls]
        self.assertTrue(any(u.endswith("/storage/v1/bucket") for u in urls), urls)
        uploads = [c for c in calls if "/object/aik-media/" in c.full_url]
        self.assertEqual(len(uploads), 2)  # bucket ensured only once
        first = uploads[0]
        self.assertEqual(first.get_method(), "POST")
        self.assertEqual(first.headers.get("Apikey"), "test-service-key")
        self.assertEqual(first.headers.get("Authorization"), "Bearer test-service-key")
        self.assertEqual(first.headers.get("X-upsert"), "true")
        self.assertEqual(first.data, b"payload")
        self.assertIn("hello/world.txt", first.full_url)

    def test_exists_false_on_404(self):
        import io
        import urllib.error
        from unittest import mock

        def fake_urlopen(request, timeout=None):
            raise urllib.error.HTTPError(request.full_url, 404, "Not Found", {}, io.BytesIO(b""))

        s = self._storage()
        with mock.patch("apps.core.supabase_storage.urllib.request.urlopen", fake_urlopen):
            self.assertFalse(s.exists("missing.png"))


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class PasswordResetTests(TestCase):
    """Reset requires the one-time code emailed to the account address."""

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        User = get_user_model()
        self.user = User.objects.create_user("resetter", "reset@x.co.ke", "OldPass-Atlas-42!")

    def _request_code(self, email="reset@x.co.ke"):
        r = self.client.post("/api/auth/password-reset/request/", {"email": email}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(mail.outbox), 1)
        m = re.search(r"(?<!\d)(\d{6})(?!\d)", mail.outbox[-1].body)
        self.assertIsNotNone(m, mail.outbox[-1].body)
        return m.group(1)

    def _confirm(self, code, new_password="NewPass-Vortex-99!"):
        return self.client.post("/api/auth/password-reset/confirm/",
                                {"email": "reset@x.co.ke", "code": code,
                                 "new_password": new_password}, format="json")

    def test_full_reset_flow_revokes_tokens(self):
        from rest_framework.authtoken.models import Token
        token, _ = Token.objects.get_or_create(user=self.user)
        code = self._request_code()
        r = self._confirm(code)
        self.assertEqual(r.status_code, 200, r.content)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewPass-Vortex-99!"))
        self.assertFalse(self.user.check_password("OldPass-Atlas-42!"))
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.assertIn(c.get("/api/memberships/me/").status_code, (401, 403))

    def test_unknown_email_generic_and_no_challenge(self):
        from .models import PasswordResetChallenge
        r = self.client.post("/api/auth/password-reset/request/",
                             {"email": "ghost@x.co.ke"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(PasswordResetChallenge.objects.count(), 0)
        self.assertEqual(len(mail.outbox), 0)

    def test_wrong_code_attempts_lock_out(self):
        code = self._request_code()
        wrong = "000001" if code != "000001" else "000002"
        for _ in range(6):
            self.assertEqual(self._confirm(wrong).status_code, 400)
        self.assertEqual(self._confirm(code).status_code, 400)  # locked after >5 attempts

    def test_expired_code_rejected(self):
        from datetime import timedelta
        from django.utils import timezone
        from .models import PasswordResetChallenge
        code = self._request_code()
        PasswordResetChallenge.objects.all().update(expires_at=timezone.now() - timedelta(minutes=1))
        self.assertEqual(self._confirm(code).status_code, 400)

    def test_weak_new_password_rejected(self):
        code = self._request_code()
        r = self._confirm(code, new_password="12345678")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("too weak", r.json()["message"].lower())
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("OldPass-Atlas-42!"))

    def test_staff_reset_then_login_still_challenged(self):
        User = get_user_model()
        staff = User.objects.create_user("resetstaff", "rstaff@x.co.ke", "OldPass-Atlas-42!")
        staff.is_staff = True
        staff.save()
        code = self._request_code("rstaff@x.co.ke")
        r = self.client.post("/api/auth/password-reset/confirm/",
                             {"email": "rstaff@x.co.ke", "code": code,
                              "new_password": "NewPass-Vortex-99!"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        login = self.client.post("/api/auth/staff/",
                                 {"username": "resetstaff", "password": "NewPass-Vortex-99!"}, format="json")
        self.assertEqual(login.status_code, 200, login.content)
        self.assertIn("challenge", login.json())  # OTP/TOTP gate still applies


PNG_1PX_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="


class ProfileAvatarDeactivateTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.user = User.objects.create_user("profiler", "prof@x.co.ke", "OldPass-Atlas-42!")
        self.client.force_authenticate(user=self.user)

    def test_avatar_upload_and_remove(self):
        from .models import UserProfile
        import base64 as _b64
        png = SimpleUploadedFile("me.png", _b64.b64decode(PNG_1PX_B64), content_type="image/png")
        r = self.client.post("/api/auth/profile/avatar/", {"file": png}, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["avatar_url"])
        prof = UserProfile.objects.get(user=self.user)
        self.assertTrue(prof.avatar)
        r2 = self.client.delete("/api/auth/profile/avatar/")
        self.assertEqual(r2.status_code, 200, r2.content)
        self.assertIsNone(r2.json()["avatar_url"])

    def test_avatar_rejects_non_image_content(self):
        bad = SimpleUploadedFile("fake.png", b"MZ executable bytes", content_type="image/png")
        r = self.client.post("/api/auth/profile/avatar/", {"file": bad}, format="multipart")
        self.assertEqual(r.status_code, 422, r.content)

    def test_deactivate_right_and_wrong_password(self):
        from rest_framework.authtoken.models import Token
        r = self.client.post("/api/auth/profile/deactivate/", {"password": "wrong-password"}, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_active)
        token, _ = Token.objects.get_or_create(user=self.user)
        r2 = self.client.post("/api/auth/profile/deactivate/", {"password": "OldPass-Atlas-42!"}, format="json")
        self.assertEqual(r2.status_code, 200, r2.content)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_active)
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_purge_deletes_only_old_deactivations(self):
        from datetime import timedelta
        from django.core.management import call_command
        from django.utils import timezone
        from .models import UserProfile
        User = get_user_model()
        old = User.objects.create_user("oldgone", "old@x.co.ke", "OldPass-Atlas-42!")
        old.is_active = False
        old.save()
        UserProfile.objects.create(user=old, deactivated_at=timezone.now() - timedelta(days=91))
        fresh = User.objects.create_user("freshgone", "fresh@x.co.ke", "OldPass-Atlas-42!")
        fresh.is_active = False
        fresh.save()
        UserProfile.objects.create(user=fresh, deactivated_at=timezone.now() - timedelta(days=1))
        call_command("purge_deactivated_users")
        self.assertFalse(User.objects.filter(username="oldgone").exists())
        self.assertTrue(User.objects.filter(username="freshgone").exists())


class GoogleMemberAuthTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()

    def _payload(self, email="newmember@gmail.com"):
        return {"email": email, "email_verified": "true", "aud": "x",
                "given_name": "New", "family_name": "Member"}

    def test_google_creates_account_and_issues_token(self):
        from unittest import mock
        User = get_user_model()
        with mock.patch("apps.core.staff_auth.verify_google_credential",
                        return_value=self._payload()):
            r = self.client.post("/api/auth/google/", {"credential": "whatever"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["is_new_user"])
        self.assertIn("token", r.json())
        user = User.objects.get(email="newmember@gmail.com")
        self.assertFalse(user.has_usable_password())
        self.assertEqual(user.first_name, "New")

    def test_google_signs_in_existing_user(self):
        from unittest import mock
        User = get_user_model()
        existing = User.objects.create_user("existingg", "exist@gmail.com", "password12345")
        with mock.patch("apps.core.staff_auth.verify_google_credential",
                        return_value=self._payload("exist@gmail.com")):
            r = self.client.post("/api/auth/google/", {"credential": "whatever"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(r.json()["is_new_user"])
        self.assertEqual(User.objects.filter(email="exist@gmail.com").count(), 1)
        self.assertTrue(existing.check_password("password12345"))

    def test_google_bad_credential_rejected(self):
        from unittest import mock
        with mock.patch("apps.core.staff_auth.verify_google_credential", return_value=None):
            r = self.client.post("/api/auth/google/", {"credential": "bogus"}, format="json")
        self.assertEqual(r.status_code, 401, r.content)

    def test_google_deactivated_account_blocked(self):
        from unittest import mock
        User = get_user_model()
        user = User.objects.create_user("goneuser", "gone@gmail.com", "password12345")
        user.is_active = False
        user.save()
        with mock.patch("apps.core.staff_auth.verify_google_credential",
                        return_value=self._payload("gone@gmail.com")):
            r = self.client.post("/api/auth/google/", {"credential": "whatever"}, format="json")
        self.assertEqual(r.status_code, 403, r.content)


class ForcedPasswordResetTests(TestCase):
    """New staff are forced to set a password before TOTP setup / the portal."""

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        User = get_user_model()
        self.staff = User.objects.create_user("freshstaff", "fresh@x.co.ke", "StartPass-Atlas-42!")
        self.staff.is_staff = True
        self.staff.save()
        self.security = StaffSecurity.objects.create(
            user=self.staff, must_setup_2fa=True, must_reset_password=True)

    def _login_with_token(self):
        from rest_framework.authtoken.models import Token
        token, _ = Token.objects.get_or_create(user=self.staff)
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        return c, token

    def test_verify_reports_must_reset_password(self):
        from apps.core import staff_auth
        result = staff_auth.start_challenge(self.staff)
        code = re.search(r"(\d{6})", mail.outbox[-1].body).group(1)
        r = self.client.post("/api/auth/staff/verify/",
                             {"challenge": result["challenge"], "code": code}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["must_reset_password"])

    def test_security_get_exposes_flag(self):
        c, _ = self._login_with_token()
        r = c.get("/api/auth/staff/security/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["must_reset_password"])

    def test_set_password_rejects_weak_and_accepts_strong(self):
        c, token = self._login_with_token()
        weak = c.post("/api/auth/staff/security/",
                      {"action": "set-password", "password": "12345678"}, format="json")
        self.assertEqual(weak.status_code, 400, weak.content)
        strong = c.post("/api/auth/staff/security/",
                        {"action": "set-password", "password": "NewPass-Vortex-99!"}, format="json")
        self.assertEqual(strong.status_code, 200, strong.content)
        self.staff.refresh_from_db()
        self.security.refresh_from_db()
        self.assertTrue(self.staff.check_password("NewPass-Vortex-99!"))
        self.assertFalse(self.security.must_reset_password)
        # The calling token survives; the portal remains 2FA-gated.
        c2 = APIClient()
        c2.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        gated = c2.get("/api/memberships/")
        self.assertEqual(gated.status_code, 403, gated.content)


class BrandedEmailHtmlTests(TestCase):
    """Regression: HTML emails must render markup, not show literal tags."""

    def _html(self):
        msg = mail.outbox[-1]
        for alt in msg.alternatives:
            if getattr(alt, "mimetype", None) == "text/html":
                return alt.content
        raise AssertionError("email has no text/html alternative")

    def test_staff_otp_html_renders_markup(self):
        from apps.core import staff_auth
        User = get_user_model()
        user = User.objects.create_user("mailstaff", "mailstaff@x.co.ke", "password12345")
        user.is_staff = True
        user.save()
        staff_auth.start_challenge(user)
        code = re.search(r"(\d{6})", mail.outbox[-1].body).group(1)
        html = self._html()
        self.assertIn(f"<strong>{code}</strong>", html)
        self.assertNotIn("&lt;strong&gt;", html)
        self.assertNotIn("<br>", mail.outbox[-1].body)  # plain-text part stays plain
        self.assertIn("Atheists In Kenya Society", html)

    def test_password_reset_html_renders_markup(self):
        from apps.core.password_reset import _issue_code
        User = get_user_model()
        user = User.objects.create_user("mailmember", "mailmember@x.co.ke", "password12345")
        _issue_code(user)
        code = re.search(r"(\d{6})", mail.outbox[-1].body).group(1)
        html = self._html()
        self.assertIn(f"<strong>{code}</strong>", html)
        self.assertNotIn("&lt;strong&gt;", html)
