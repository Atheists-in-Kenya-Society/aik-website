"""Self-service profile: avatar picture + account deactivation.

Used by both the member portal and the staff portal (same user model).
Deactivation is immediate (tokens revoked, sign-in blocked) and the
account is permanently deleted by the `purge_deactivated_users`
management command once it has been deactivated for 90 days. Staff can
reactivate a deactivated account sooner from the staff directory.
"""
from django.core.cache import cache  # noqa: F401  (kept for parity with other auth views)
from rest_framework import permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import UserProfile, audit
from .uploads import AVATAR_EXTS, MAX_AVATAR_BYTES, validate_upload


def _profile_payload(user) -> dict:
    profile, _ = UserProfile.objects.get_or_create(user=user)
    return {
        "id": user.id, "username": user.username, "email": user.email,
        "first_name": user.first_name, "last_name": user.last_name,
        "is_staff": user.is_staff, "is_superuser": user.is_superuser,
        "avatar_url": profile.avatar.url if profile.avatar else None,
        "deactivated_at": profile.deactivated_at.isoformat() if profile.deactivated_at else None,
    }


class MyProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(_profile_payload(request.user))


class AvatarView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        upload = request.FILES.get("file") or request.FILES.get("avatar")
        if upload is None:
            return Response({"success": False, "message": "No image file was sent."},
                            status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        error = validate_upload(upload, allowed_exts=AVATAR_EXTS,
                                max_bytes=MAX_AVATAR_BYTES, label="profile picture")
        if error:
            return Response({"success": False, "message": error},
                            status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        profile.avatar = upload
        profile.save(update_fields=["avatar", "updated_at"])
        return Response({"success": True, **_profile_payload(request.user)})

    def delete(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        if profile.avatar:
            profile.avatar.delete(save=False)
            profile.avatar = ""
            profile.save(update_fields=["avatar", "updated_at"])
        return Response({"success": True, **_profile_payload(request.user)})


class DeactivateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        password = str(request.data.get("password", ""))
        if not request.user.check_password(password):
            return Response({"success": False, "message": "Password is incorrect."},
                            status=status.HTTP_400_BAD_REQUEST)
        from django.utils import timezone
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        profile.deactivated_at = timezone.now()
        profile.save(update_fields=["deactivated_at", "updated_at"])
        request.user.is_active = False
        request.user.save(update_fields=["is_active"])
        Token.objects.filter(user=request.user).delete()
        audit(request.user, "account_deactivated",
              "Self-deactivated; eligible for permanent deletion after 90 days")
        return Response({"success": True,
                         "message": "Account deactivated. It will be permanently deleted after 90 days "
                                    "unless reactivated by AIK staff."})
