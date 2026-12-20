"""Password reset with identity confirmation for members and staff.

Flow: request a one-time code by account email (generic response — no
account enumeration) -> the code is emailed to the registered address
(6 digits, HMAC-hashed at rest, 15-minute TTL, max 5 attempts,
single-use) -> entering it confirms identity and unlocks setting a new
password (full password validators). On success every existing API
token for the user is revoked, forcing a fresh sign-in everywhere
(staff still face the OTP/TOTP challenge after password login).
"""
import hmac
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordValidationError
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import PasswordResetChallenge, audit
from .staff_auth import digest

GENERIC_REQUESTED = "If an account exists for that email, a one-time reset code has been sent to it."
GENERIC_INVALID = "This reset code is invalid or has expired. Request a new one if needed."


def _issue_code(user) -> None:
    PasswordResetChallenge.objects.filter(user=user, used_at__isnull=True).delete()
    code = f"{secrets.randbelow(1_000_000):06d}"
    ttl = int(getattr(settings, "PWD_RESET_TTL_MINUTES", 15))
    PasswordResetChallenge.objects.create(
        user=user, code_hash=digest(f"pwdreset:{code}"),
        expires_at=timezone.now() + timedelta(minutes=ttl))
    from django.utils.html import escape
    from apps.notifications.branding import shell_html
    from apps.notifications.providers import send_email as branded_send
    branded_send(
        user.email, "Your AIK password reset code",
        f"Your password reset code is {code}. It expires in {ttl} minutes.\n"
        "Entering this code confirms it's you and lets you set a new password.\n"
        "If you didn't request this, ignore this email — your password has not changed.\n",
        html_body=shell_html(
            f"Your password reset code is <strong>{escape(code)}</strong>. It expires in {ttl} minutes.<br>"
            "Entering this code confirms it’s you and lets you set a new password.<br>"
            "If you didn’t request this, ignore this email — your password has not changed."))


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "pwd_reset"

    def post(self, request):
        email = str(request.data.get("email", "")).strip()
        user = (get_user_model().objects.filter(email__iexact=email, is_active=True).first()
                if email else None)
        if user is not None and user.email:
            try:
                _issue_code(user)
                audit(user, "password_reset_requested", f"to {user.email}")
            except Exception:
                pass  # never reveal whether the email exists or sending failed
        return Response({"success": True, "message": GENERIC_REQUESTED})


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "pwd_reset"

    def post(self, request):
        email = str(request.data.get("email", "")).strip()
        code = str(request.data.get("code", "")).strip()
        new_password = str(request.data.get("new_password", ""))
        user = (get_user_model().objects.filter(email__iexact=email, is_active=True).first()
                if email else None)
        challenge = None
        if user is not None:
            challenge = (PasswordResetChallenge.objects
                         .filter(user=user, used_at__isnull=True, expires_at__gt=timezone.now())
                         .order_by("-created_at").first())
        if challenge is None:
            return Response({"success": False, "message": GENERIC_INVALID},
                            status=status.HTTP_400_BAD_REQUEST)
        challenge.attempts += 1
        challenge.save(update_fields=["attempts", "updated_at"])
        if challenge.attempts > 5 or not hmac.compare_digest(
                challenge.code_hash, digest(f"pwdreset:{code}")):
            if challenge.attempts > 5:
                challenge.used_at = timezone.now()
                challenge.save(update_fields=["used_at", "updated_at"])
            return Response({"success": False, "message": GENERIC_INVALID},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(new_password, user=user)
        except PasswordValidationError as exc:
            return Response({"success": False,
                             "message": "Password is too weak: " + " ".join(exc.messages)},
                            status=status.HTTP_400_BAD_REQUEST)
        user.set_password(new_password)
        user.save(update_fields=["password"])
        challenge.used_at = timezone.now()
        challenge.save(update_fields=["used_at", "updated_at"])
        PasswordResetChallenge.objects.filter(user=user, used_at__isnull=True).delete()
        Token.objects.filter(user=user).delete()
        audit(user, "password_reset_completed", "all tokens revoked")
        return Response({"success": True,
                         "message": "Password changed. Sign in with your new password."})
