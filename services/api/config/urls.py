from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.core.password_reset import PasswordResetConfirmView, PasswordResetRequestView
from apps.core.profile_views import AvatarView, DeactivateView, MyProfileView
from apps.core.staff_auth import GoogleMemberAuthView
from apps.core.staff_auth import LogoutView, MemberTokenLoginView
from rest_framework.permissions import IsAdminUser
from apps.core import staff_auth


def health(_request):
    return JsonResponse({
        "service": "aik-api", "status": "ok", "version": "1.0",
        "services": ["payments", "memberships", "events", "notifications",
                     "content", "shop", "analytics"],
    })


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health),
    path("api/auth/token/", MemberTokenLoginView.as_view(), name="api-token"),
    path("api/auth/google/", GoogleMemberAuthView.as_view(), name="google-member-auth"),
    path("api/auth/logout/", LogoutView.as_view(), name="api-logout"),
    path("api/auth/password-reset/request/", PasswordResetRequestView.as_view(), name="pwd-reset-request"),
    path("api/auth/password-reset/confirm/", PasswordResetConfirmView.as_view(), name="pwd-reset-confirm"),
    path("api/auth/profile/", MyProfileView.as_view(), name="my-profile"),
    path("api/auth/profile/avatar/", AvatarView.as_view(), name="my-avatar"),
    path("api/auth/profile/deactivate/", DeactivateView.as_view(), name="my-deactivate"),
    path("api/auth/", include("apps.core.urls")),
    path("api/auth/staff/", staff_auth.StaffLoginView.as_view(), name="staff-login"),
    path("api/auth/staff/verify/", staff_auth.StaffVerifyView.as_view(), name="staff-verify"),
    path("api/auth/staff/invites/", staff_auth.StaffInviteView.as_view(), name="staff-invites"),
    path("api/auth/staff/invites/accept/", staff_auth.StaffInviteAcceptView.as_view(), name="staff-invite-accept"),
    path("api/auth/staff/security/", staff_auth.StaffSecurityView.as_view(), name="staff-security"),
    path("api/auth/staff/directory/", staff_auth.StaffDirectoryView.as_view(), name="staff-directory"),
    # API schema/docs are staff-only (is_staff) — never linked from the public site.
    path("api/schema/", SpectacularAPIView.as_view(permission_classes=[IsAdminUser]), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema", permission_classes=[IsAdminUser]), name="swagger-ui"),
    path("api/payments/", include("apps.payments.urls")),
    path("api/memberships/", include("apps.memberships.urls")),
    path("api/events/", include("apps.events.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/content/", include("apps.content.urls")),
    path("api/shop/", include("apps.shop.urls")),
    path("api/analytics/", include("apps.analytics.urls")),
    path("api/tracking/", include("apps.tracking.urls")),
    path("api/petitions/", include("apps.petitions.urls")),
    path("api/media/", include("apps.media.urls")),
    path("api/chat/", include("apps.chat.urls")),
]
