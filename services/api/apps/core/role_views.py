"""Staff role matrix, site feature toggles (no secrets — env-only)."""
from django.conf import settings
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import RolePolicy, SiteSetting, audit
from .permissions import PERMISSION_CATALOG, effective_permissions, sync_role_policy
from .staff_auth import IsSuperAdmin

FEATURE_TOGGLES = {
    "maintenance_mode": False,
    "registrations_open": True,
    "donations_open": True,
    "shop_open": True,
    "petitions_open": True,
    "tracking_enabled": True,
}


def _all_settings() -> dict:
    stored = {s.key: s.value for s in SiteSetting.objects.all()}
    out = {k: {"value": (stored.get(k) or {}).get("value", default), "public": True}
           for k, default in FEATURE_TOGGLES.items()}
    return out


class MyPermissionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({
            "matrix": effective_permissions(request.user),
            "catalog": PERMISSION_CATALOG,
            "roles": sorted(request.user.groups.values_list("name", flat=True)),
        })


class RoleListCreateView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response({
            "catalog": PERMISSION_CATALOG,
            "roles": [{"id": p.id, "name": p.name, "description": p.description, "matrix": p.matrix}
                      for p in RolePolicy.objects.order_by("name")],
        })

    def post(self, request):
        name = str(request.data.get("name", "")).strip()
        matrix = request.data.get("matrix") if isinstance(request.data.get("matrix"), dict) else {}
        if not name:
            return Response({"message": "Role name is required."}, status=400)
        # keep only catalogued services/actions
        clean = {svc: {a: bool(v) for a, v in (acts or {}).items() if a in PERMISSION_CATALOG.get(svc, [])}
                 for svc, acts in matrix.items() if svc in PERMISSION_CATALOG}
        policy, _ = RolePolicy.objects.update_or_create(
            name=name, defaults={"description": str(request.data.get("description", "")), "matrix": clean})
        sync_role_policy(policy)
        audit(request.user, "staff_role_saved", name)
        return Response({"success": True, "id": policy.id, "name": policy.name, "matrix": policy.matrix})


class PublicSettingsView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        return Response({k: v["value"] for k, v in _all_settings().items()})


class StaffSettingsView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response({"toggles": _all_settings()})

    def put(self, request):
        toggles = request.data.get("toggles") if isinstance(request.data.get("toggles"), dict) else request.data
        for key, value in (toggles or {}).items():
            if key in FEATURE_TOGGLES:
                SiteSetting.objects.update_or_create(
                    key=key, defaults={"value": {"value": bool(value)}, "updated_by": request.user})
        audit(request.user, "site_settings_updated", ",".join(sorted((toggles or {}).keys())))
        return Response({"success": True, "toggles": _all_settings()})


class SystemInfoView(APIView):
    """Super-admin: deployment snapshot for the Settings page."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_superuser:
            return Response({"message": "Super Admin only."}, status=403)
        from django.apps import apps
        from django.db import connection
        from django.db.migrations.recorder import MigrationRecorder
        recorder = MigrationRecorder(connection)
        recorder.ensure_schema()
        applied_count = recorder.migration_qs.count()
        models_count = {}
        for app in apps.get_app_configs():
            if app.name.startswith("apps."):
                models_count[app.label] = len(list(app.get_models()))
        return Response({
            "version": "1.0.0",
            "django": __import__("django").__version__,
            "database": connection.vendor,
            "migrations_applied": applied_count,
            "services": sorted(models_count.keys()),
            "models_per_service": models_count,
            "debug": settings.DEBUG,
        })


class BackupExportView(APIView):
    """Super-admin: full portal data backup as JSON (audited). Excludes
    credentials, tokens, OTP challenges and petition ID hashes."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_superuser:
            return Response({"message": "Super Admin only."}, status=403)
        import json as _json
        from django.core.serializers import serialize
        from django.http import HttpResponse
        from apps.content.models import Article, Enquiry, Subscriber
        from apps.events.models import Event
        from apps.media.models import MediaItem
        from apps.memberships.models import Member
        from apps.payments.models import Expense, Fund, Payment, Pledge
        from apps.petitions.models import Petition
        from apps.shop.models import Order, Product
        from .models import AuditLog
        collections = {
            "funds": Fund.objects.all(), "expenses": Expense.objects.all(),
            "payments": Payment.objects.all(), "pledges": Pledge.objects.all(),
            "members": Member.objects.all(), "events": Event.objects.all(),
            "petitions": Petition.objects.all(), "articles": Article.objects.all(),
            "media": MediaItem.objects.all(), "products": Product.objects.all(),
            "orders": Order.objects.all(), "enquiries": Enquiry.objects.all(),
            "subscribers": Subscriber.objects.all(), "audit_log": AuditLog.objects.all(),
        }
        payload = {name: _json.loads(serialize("json", qs)) for name, qs in collections.items()}
        audit(request.user, "data_backup_exported")
        resp = HttpResponse(_json.dumps(payload, indent=1), content_type="application/json")
        resp["Content-Disposition"] = 'attachment; filename="aik-backup.json"'
        return resp


class SecurityAuditView(APIView):
    """Staff: recent security-relevant audit entries (logins, invites, 2FA, exports)."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.is_staff:
            return Response({"message": "Staff only."}, status=403)
        from .models import AuditLog
        try:
            limit = max(1, min(200, int(request.query_params.get("limit", 50))))
        except ValueError:
            limit = 50
        rows = []
        for entry in AuditLog.objects.select_related("user").order_by("-id")[:limit]:
            rows.append({
                "id": entry.id, "action": entry.action, "detail": entry.detail,
                "username": entry.user.username if entry.user else "",
                "created_at": entry.created_at.isoformat(),
            })
        return Response({"results": rows})
