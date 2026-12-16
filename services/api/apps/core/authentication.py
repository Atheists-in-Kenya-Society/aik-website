"""Token authentication that enforces mandatory 2FA onboarding: invited
staff receive a token after email verification, but until TOTP setup is
completed the token can only call the security/setup endpoints."""
from django.conf import settings
from django.utils import timezone
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import PermissionDenied

ALLOWED_SUFFIXES = (
    "/api/auth/staff/security/",
    "/api/auth/staff/verify/",
    "/api/auth/staff/login/",
    "/api/auth/staff/",
    "/api/auth/token/",
    "/api/auth/google/",
    "/api/auth/logout/",
    "/api/auth/password-reset/",
    "/api/auth/profile/",
    "/api/health/",
    "/api/schema/",
    "/api/docs/",
)


class MandatorySetupTokenAuthentication(TokenAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        ttl_days = int(getattr(settings, "AUTH_TOKEN_TTL_DAYS", 30))
        if token.created and (timezone.now() - token.created).days >= ttl_days:
            token.delete()
            return None
        path = request.path or ""
        if path.startswith("/api/") and not any(path.startswith(p) for p in ALLOWED_SUFFIXES):
            from .models import StaffSecurity
            sec = StaffSecurity.objects.filter(user=user).first()
            if user.is_staff and sec is not None and not sec.totp_enabled:
                raise PermissionDenied({
                    "success": False,
                    "setup_required": True,
                    "message": "Complete two-factor authentication setup in Security & sign-in before continuing.",
                })
        return result
