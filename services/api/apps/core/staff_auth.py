"""Staff invitations, password/email/TOTP authentication, and Google ID tokens."""
import base64
import hashlib
import hmac
import json
import secrets
import struct
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import Group
from django.core.mail import send_mail  # noqa: F401  (fallback import kept for clarity)
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.throttling import ScopedRateThrottle
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import StaffChallenge, StaffInvite, StaffSecurity, audit
from .permissions import ALL_STAFF_GROUPS, user_has_role


def digest(value):
    return hmac.new(settings.SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()


def new_totp_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def totp(secret, at=None):
    at = at or timezone.now().timestamp()
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    counter = int(at // 30)
    msg = struct.pack(">Q", counter)
    h = hmac.new(key, msg, hashlib.sha1).digest()
    offset = h[-1] & 15
    number = struct.unpack(">I", h[offset:offset + 4])[0] & 0x7fffffff
    return f"{number % 1_000_000:06d}"


def valid_totp(secret, value):
    if not value or not str(value).isdigit():
        return False
    now = timezone.now().timestamp()
    return any(hmac.compare_digest(totp(secret, now + offset * 30), str(value)) for offset in (-1, 0, 1))


def start_challenge(user):
    security, _ = StaffSecurity.objects.get_or_create(user=user)
    method = "totp" if security.totp_enabled else "email"
    raw = secrets.token_urlsafe(24)
    code = f"{secrets.randbelow(1_000_000):06d}" if method == "email" else ""
    ttl = int(getattr(settings, "STAFF_OTP_TTL_MINUTES", 10))
    challenge = StaffChallenge.objects.create(
        user=user, code_hash=(f"{digest(code)}:{digest(raw)}" if code else f"totp:{digest(raw)}"), method=method,
        expires_at=timezone.now() + timedelta(minutes=ttl),
    )
    if method == "email":
        from django.utils.html import escape
        from apps.notifications.branding import shell_html
        from apps.notifications.providers import send_email as _branded_send
        _branded_send(user.email, "Your AIK staff sign-in code",
                      f"Your verification code is {code}. It expires in {ttl} minutes.\n"
                      f"Never share this code — AIK staff will never ask for it.\n",
                      html_body=shell_html(
                          f"Your verification code is <strong>{escape(code)}</strong>. It expires in {ttl} minutes.<br>"
                          f"Never share this code — AIK staff will never ask for it."))
    return {"challenge": raw, "method": method, "email_hint": mask_email(user.email), "expires_in": ttl * 60}


def mask_email(email):
    if "@" not in (email or ""):
        return ""
    name, domain = email.split("@", 1)
    return f"{name[:1]}{'•' * min(5, max(2, len(name) - 1))}@{domain}"


def complete_challenge(raw, code):
    rows = StaffChallenge.objects.select_related("user").filter(
        expires_at__gt=timezone.now(), attempts__lt=5,
    )
    row = rows.filter(method="email", code_hash__endswith=f":{digest(raw)}").first()
    if row is None:
        row = rows.filter(method="totp", code_hash=f"totp:{digest(raw)}").first()
    if not row:
        return None
    row.attempts += 1
    row.save(update_fields=["attempts", "updated_at"])
    if row.method == "email":
        expected, _ = row.code_hash.split(":", 1)
        valid = hmac.compare_digest(expected, digest(str(code)))
    else:
        security = StaffSecurity.objects.get(user=row.user)
        valid = security.totp_enabled and valid_totp(security.totp_secret, str(code))
        if not valid:
            digest_backup = digest(f"backup:{str(code).replace('-','').upper()}")
            if digest_backup in (security.backup_code_hashes or []):
                security.backup_code_hashes = [h for h in security.backup_code_hashes if h != digest_backup]
                security.save(update_fields=["backup_code_hashes", "updated_at"])
                valid = True
    if not valid:
        return None
    if row.method == "email":
        sec, _ = StaffSecurity.objects.get_or_create(user=row.user)
        if not sec.email_verified:
            sec.email_verified = True
            sec.save(update_fields=["email_verified", "updated_at"])
    StaffChallenge.objects.filter(user=row.user).delete()
    token, _ = Token.objects.get_or_create(user=row.user)
    return row.user, token.key


class StaffLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "staff_auth"

    def post(self, request):
        if request.data.get("credential"):
            user = google_staff_user(request.data["credential"])
        else:
            user = authenticate(request, username=request.data.get("username", ""),
                                password=request.data.get("password", ""))
        if not user or not user.is_active or not user.is_staff or not user.email:
            return Response({"message": "Invalid staff sign-in details."}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            result = start_challenge(user)
        except Exception:
            return Response({"message": "Could not send a verification code. Check staff email configuration."},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response(result)


class StaffVerifyView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "staff_verify"

    def post(self, request):
        result = complete_challenge(str(request.data.get("challenge", "")), str(request.data.get("code", "")))
        if not result:
            return Response({"message": "Code is invalid or expired."}, status=status.HTTP_400_BAD_REQUEST)
        user, token = result
        sec = StaffSecurity.objects.filter(user=user).first()
        setup_required = bool(user.is_staff and not (sec and sec.totp_enabled))
        return Response({"token": token, "username": user.get_username(),
                         "setup_required": setup_required,
                         "must_reset_password": bool(sec and sec.must_reset_password),
                         "email_verified": bool(sec and sec.email_verified)})


def verify_google_credential(credential):
    """Verify a Google ID token via tokeninfo; return payload or None."""
    client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
    if not client_id or not credential:
        return None
    try:
        url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": credential})
        with urllib.request.urlopen(url, timeout=5) as response:
            payload = json.loads(response.read().decode())
        if payload.get("aud") != client_id or payload.get("email_verified") != "true":
            return None
        if not payload.get("email"):
            return None
        return payload
    except Exception:
        return None


def google_staff_user(credential):
    payload = verify_google_credential(credential)
    if payload is None:
        return None
    return get_user_model().objects.filter(email__iexact=payload.get("email", ""), is_staff=True).first()


class GoogleMemberAuthView(APIView):
    """Member Google sign-in / registration: find-or-create by verified email."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        payload = verify_google_credential(str(request.data.get("credential", "")))
        if payload is None:
            return Response({"success": False, "message": "Google sign-in could not be verified. Please try again."},
                            status=status.HTTP_401_UNAUTHORIZED)
        email = payload["email"].strip().lower()
        User = get_user_model()
        user = User.objects.filter(email__iexact=email).first()
        is_new = False
        if user is None:
            base_username = email.split("@")[0][:30] or "member"
            username = base_username
            suffix = 2
            while User.objects.filter(username__iexact=username).exists():
                username = f"{base_username}{suffix}"
                suffix += 1
            user = User.objects.create_user(
                username=username, email=email,
                first_name=str(payload.get("given_name", ""))[:150],
                last_name=str(payload.get("family_name", ""))[:150])
            user.set_unusable_password()
            user.save(update_fields=["password", "first_name", "last_name"])
            is_new = True
        if not user.is_active:
            return Response({"success": False,
                             "message": "This account has been deactivated. Contact AIK staff if you believe this is an error."},
                            status=status.HTTP_403_FORBIDDEN)
        try:
            from apps.memberships import services as member_services
            member_services.link_member_by_email(user)
        except Exception:
            pass
        token, _ = Token.objects.get_or_create(user=user)
        audit(user, "google_sign_in", "new account" if is_new else "existing account")
        return Response({"success": True, "token": token.key, "username": user.username,
                         "is_new_user": is_new})


class IsSuperAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return user_has_role(request.user, "AIK Super Admin")


class StaffInviteView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response({"roles": ALL_STAFF_GROUPS,
                         "results": list(StaffInvite.objects.order_by("-id").values("id", "email", "role", "expires_at", "accepted_at"))})

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        role = str(request.data.get("role", ""))
        if role not in ALL_STAFF_GROUPS or not email or "@" not in email:
            return Response({"message": "Provide a valid email and staff role."}, status=400)
        User = get_user_model()
        existing = User.objects.filter(email__iexact=email).first()
        if existing and existing.is_active:
            return Response({"message": "An active account already uses this email."}, status=409)
        if existing:
            user = existing
            user.is_staff = True
            user.save(update_fields=["is_staff"])
        else:
            base = email.split("@", 1)[0][:120]
            username = base
            while User.objects.filter(username=username).exists():
                username = f"{base[:105]}-{secrets.token_hex(4)}"
            user = User.objects.create_user(username=username, email=email, is_active=False, is_staff=True)
        user.groups.clear()
        user.groups.add(Group.objects.get_or_create(name=role)[0])
        raw = secrets.token_urlsafe(32)
        invite = StaffInvite.objects.create(email=email, role=role, token_hash=digest(raw),
                    expires_at=timezone.now() + timedelta(days=7), invited_by=request.user)
        link = request.build_absolute_uri(f"/staff?invite={raw}")
        from django.utils.html import escape
        from apps.notifications.branding import shell_html
        from apps.notifications.providers import send_email as _branded_send
        _branded_send(email, "You are invited to the AIK staff portal",
                      f"Accept your AIK staff invitation ({role}): {link}\nThis link expires in 7 days.\n",
                      html_body=shell_html(
                          f"You've been invited to join the AIK staff portal as <strong>{escape(role)}</strong>.<br>"
                          f'<a href="{escape(link)}">Accept your invitation</a> within 7 days to set your password and complete two-factor setup.'))
        return Response({"success": True, "id": invite.id}, status=201)


class StaffInviteAcceptView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        raw = str(request.data.get("token", ""))
        invite = StaffInvite.objects.filter(token_hash=digest(raw), accepted_at__isnull=True,
                                             expires_at__gt=timezone.now()).first()
        password = str(request.data.get("password", ""))
        if not invite:
            return Response({"message": "Invitation is invalid or expired."}, status=400)
        try:
            validate_password(password)
        except PasswordValidationError as exc:
            return Response({"message": "Password is too weak: " + " ".join(exc.messages)}, status=400)
        user = get_user_model().objects.get(email__iexact=invite.email)
        user.set_password(password)
        user.is_active = True
        user.save(update_fields=["password", "is_active"])
        security, _ = StaffSecurity.objects.get_or_create(user=user)
        security.must_setup_2fa = True
        security.email_verified = False
        security.save(update_fields=["must_setup_2fa", "email_verified", "updated_at"])
        invite.accepted_at = timezone.now()
        invite.save(update_fields=["accepted_at", "updated_at"])
        return Response({"success": True})


class StaffSecurityView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        security, _ = StaffSecurity.objects.get_or_create(user=request.user)
        return Response({"username": request.user.username, "email": request.user.email,
                         "groups": list(request.user.groups.values_list("name", flat=True)),
                         "totp_enabled": security.totp_enabled, "email_verified": bool(request.user.email),
                         "email_otp_verified": security.email_verified,
                         "must_setup_2fa": bool(security.must_setup_2fa or not security.totp_enabled),
                         "must_reset_password": bool(security.must_reset_password),
                         "backup_codes_remaining": len(security.backup_code_hashes or [])})

    def post(self, request):
        security, _ = StaffSecurity.objects.get_or_create(user=request.user)
        action = request.data.get("action")
        if action == "set-password":
            # Forced onboarding: the user is already authenticated (OTP/TOTP proved
            # identity); this only replaces the password and clears the flag.
            try:
                validate_password(str(request.data.get("password", "")), user=request.user)
            except PasswordValidationError as exc:
                return Response({"message": "Password is too weak: " + " ".join(exc.messages)}, status=400)
            request.user.set_password(str(request.data.get("password", "")))
            request.user.save(update_fields=["password"])
            security.must_reset_password = False
            security.save(update_fields=["must_reset_password", "updated_at"])
            # Token survives (it is user-scoped, not password-scoped); other
            # sessions are revoked so the new password is the only one valid.
            Token.objects.filter(user=request.user).exclude(key=request.auth.key if isinstance(request.auth, Token) else "").delete()
            audit(request.user, "staff_password_set", "Forced onboarding password set")
            return Response({"success": True, "must_reset_password": False})
        if action == "setup":
            if security.totp_enabled:
                return Response({"message": "Authenticator verification is already enabled."}, status=409)
            security.totp_secret = new_totp_secret()
            security.save(update_fields=["totp_secret", "updated_at"])
            issuer = urllib.parse.quote("AIK Staff")
            account = urllib.parse.quote(request.user.email or request.user.username)
            uri = f"otpauth://totp/{issuer}:{account}?secret={security.totp_secret}&issuer={issuer}&digits=6&period=30"
            return Response({"secret": security.totp_secret, "otpauth_url": uri})
        if action == "confirm":
            if not security.totp_secret or not valid_totp(security.totp_secret, str(request.data.get("code", ""))):
                return Response({"message": "Authenticator code did not match."}, status=400)
            security.totp_enabled = True
            security.must_setup_2fa = False
            backup_plain = ["".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(8)) for _ in range(8)]
            security.backup_code_hashes = [digest(f"backup:{c}") for c in backup_plain]
            security.setup_completed_at = timezone.now()
            security.save(update_fields=["totp_enabled", "must_setup_2fa", "setup_completed_at", "backup_code_hashes", "updated_at"])
            return Response({"totp_enabled": True, "must_setup_2fa": False,
                             "backup_codes": ["-".join([c[:4], c[4:]]) for c in backup_plain]})
        if action == "disable":
            if not security.totp_enabled or not valid_totp(security.totp_secret, str(request.data.get("code", ""))):
                return Response({"message": "Authenticator code did not match."}, status=400)
            security.totp_enabled = False
            security.totp_secret = ""
            security.backup_code_hashes = []
            security.save(update_fields=["totp_enabled", "totp_secret", "backup_code_hashes", "updated_at"])
            return Response({"totp_enabled": False})
        return Response({"message": "Unknown security action."}, status=400)


class StaffDirectoryView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        User = get_user_model()
        return Response({"results": [{"id": u.id, "username": u.username, "email": u.email,
            "name": u.get_full_name(), "active": u.is_active, "roles": list(u.groups.values_list("name", flat=True))}
            for u in User.objects.filter(is_staff=True).prefetch_related("groups").order_by("username")]})

    def patch(self, request):
        try:
            user = get_user_model().objects.get(pk=request.data.get("id"), is_staff=True)
        except (get_user_model().DoesNotExist, ValueError, TypeError):
            return Response({"message": "Staff account not found."}, status=404)
        if user.pk == request.user.pk:
            return Response({"message": "You cannot change your own staff access here."}, status=400)
        roles = request.data.get("roles")
        if roles is not None:
            if not isinstance(roles, list) or any(r not in ALL_STAFF_GROUPS for r in roles):
                return Response({"message": f"Roles must be within: {', '.join(ALL_STAFF_GROUPS)}."}, status=400)
            user.groups.set([Group.objects.get_or_create(name=r)[0] for r in roles])
        elif request.data.get("role") is not None:
            role = request.data.get("role")
            if role not in ALL_STAFF_GROUPS:
                return Response({"message": "Unknown role."}, status=400)
            user.groups.clear()
            user.groups.add(Group.objects.get_or_create(name=role)[0])
        if "is_staff" in request.data:
            user.is_staff = bool(request.data["is_staff"])
            user.save(update_fields=["is_staff"])
        if "active" in request.data:
            user.is_active = bool(request.data["active"])
            user.save(update_fields=["is_active"])
        return Response({"success": True})


class StaffProfileView(APIView):
    """Own-profile: identity details staff can update from the portal."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_staff:
            return Response({"message": "Staff only."}, status=403)
        security, _ = StaffSecurity.objects.get_or_create(user=request.user)
        member = None
        try:
            from apps.memberships.models import Member
            m = Member.objects.filter(user=request.user).first()
            if m is not None:
                member = {"member_ref": m.member_ref, "role_title": m.role_title,
                          "membership_type": m.membership_type, "status": m.status}
        except Exception:
            member = None
        from .models import UserProfile as _UP
        _prof = _UP.objects.filter(user=request.user).first()
        return Response({
            "avatar_url": _prof.avatar.url if _prof and _prof.avatar else None,
            "id": request.user.id,
            "username": request.user.username,
            "first_name": request.user.first_name,
            "last_name": request.user.last_name,
            "email": request.user.email,
            "phone": security.phone,
            "bio": security.bio,
            "groups": list(request.user.groups.values_list("name", flat=True)),
            "is_superuser": request.user.is_superuser,
            "date_joined": request.user.date_joined.isoformat(),
            "security": {
                "totp_enabled": security.totp_enabled,
                "email_verified": security.email_verified,
                "must_setup_2fa": security.must_setup_2fa,
                "backup_codes_remaining": len(security.backup_code_hashes or []),
            },
            "membership": member,
        })

    def patch(self, request):
        if not request.user.is_staff:
            return Response({"message": "Staff only."}, status=403)
        user = request.user
        changed = []
        if "first_name" in request.data:
            user.first_name = str(request.data["first_name"])[:150]
            changed.append("first_name")
        if "last_name" in request.data:
            user.last_name = str(request.data["last_name"])[:150]
            changed.append("last_name")
        if "email" in request.data:
            email = str(request.data["email"]).strip().lower()
            if "@" not in email:
                return Response({"message": "Enter a valid email."}, status=422)
            if User.objects.filter(email__iexact=email).exclude(id=user.id).exists():
                return Response({"message": "That email is already in use."}, status=422)
            user.email = email
            changed.append("email")
        user.save(update_fields=[f for f in changed])
        security, _ = StaffSecurity.objects.get_or_create(user=user)
        sec_changed = []
        if "phone" in request.data:
            security.phone = str(request.data["phone"])[:20]
            sec_changed.append("phone")
        if "bio" in request.data:
            security.bio = str(request.data["bio"])[:1000]
            sec_changed.append("bio")
        if sec_changed:
            security.save(update_fields=sec_changed + ["updated_at"])
        audit(user, "staff_profile_updated", ",".join(changed + sec_changed))
        return Response({"success": True, "updated": changed + sec_changed})


class RotateTokenView(APIView):
    """Invalidate all existing tokens for the user and issue a fresh one."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        token = Token.objects.create(user=request.user)
        audit(request.user, "staff_token_rotated")
        return Response({"success": True, "token": token.key,
                         "message": "Signed in on this device with a new token. Other devices must sign in again."})


class MemberTokenLoginView(ObtainAuthToken):
    """Member portal username/password login, rate-limited (10/min per IP)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class LogoutView(APIView):
    """Server-side logout: deletes the caller's token so it cannot be reused."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if isinstance(request.auth, Token):
            request.auth.delete()
        return Response({"success": True, "message": "Signed out."})
