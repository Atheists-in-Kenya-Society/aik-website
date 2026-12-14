from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.authtoken.views import obtain_auth_token


def health(_request):
    return JsonResponse({
        "service": "aik-api", "status": "ok", "version": "1.0",
        "services": ["payments", "memberships", "events", "notifications",
                     "content", "shop", "analytics"],
        "docs": "/api/docs/",
    })


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health),
    path("api/auth/token/", obtain_auth_token, name="api-token"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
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
]
