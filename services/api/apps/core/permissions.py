"""Role-based staff permissions.

Superusers pass everything. Other staff pass if they belong to one of the
named Django groups (seeded by `seed_roles`). Roles used across services:
AIK Super Admin, Treasurer, Content Editor, Media Manager, Membership Officer,
Events Officer, Petitions Officer.
"""
from rest_framework import permissions

ALL_STAFF_GROUPS = [
    "AIK Super Admin", "Treasurer", "Content Editor", "Media Manager",
    "Membership Officer", "Events Officer", "Petitions Officer", "Auditor",
]


def user_has_role(user, *roles: str) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    if not roles:
        roles = ALL_STAFF_GROUPS
    return user.groups.filter(name__in=roles).exists()


class HasStaffRole(permissions.BasePermission):
    """Write access for named staff roles; reads per default rules of the view."""

    roles: tuple = ()

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return user_has_role(request.user, *self.roles)


def staff_role(*roles):
    return type(f"HasRole_{'_'.join(r.replace(' ', '') for r in roles)}", (HasStaffRole,), {"roles": roles})


# --- Per-service action matrix (tap-to-select role builder) -------------------
PERMISSION_CATALOG = {
    "dashboard": ["view"],
    "visitors": ["view", "export"],
    "payments": ["view", "export"],
    "funds": ["view", "create", "edit", "delete"],
    "expenses": ["view", "create", "edit", "verify", "export"],
    "pledges": ["view", "create", "edit"],
    "members": ["view", "create", "edit", "export"],
    "events": ["view", "create", "edit", "delete"],
    "petitions": ["view", "create", "edit", "delete", "export"],
    "media": ["view", "create", "edit", "delete", "upload"],
    "content": ["view", "create", "edit", "publish", "delete"],
    "shop": ["view", "create", "edit", "delete"],
    "orders": ["view", "edit", "notify"],
    "inbox": ["view", "reply", "assign"],
    "notifications": ["view", "send", "templates"],
    "chat": ["view", "send"],
    "staff": ["view", "invite", "roles"],
    "security": ["view", "manage"],
    "settings": ["view", "edit"],
}


def sync_role_policy(policy) -> None:
    """Compile a RolePolicy matrix onto the same-named Django Group's permissions."""
    from django.contrib.auth.models import Group, Permission
    from django.contrib.contenttypes.models import ContentType
    from .models import RolePolicy

    group, _ = Group.objects.get_or_create(name=policy.name)
    ct = ContentType.objects.get_for_model(RolePolicy)
    wanted = set()
    for service, actions in (policy.matrix or {}).items():
        for action, enabled in (actions or {}).items():
            if enabled:
                perm, _ = Permission.objects.get_or_create(
                    codename=f"{service}_{action}",
                    defaults={"name": f"AIK {service} {action}", "content_type": ct})
                wanted.add(perm.pk)
    group.permissions.set(wanted)


def effective_permissions(user) -> dict:
    """Union of the user's role-policy matrices (superusers: everything)."""
    result = {svc: {a: False for a in acts} for svc, acts in PERMISSION_CATALOG.items()}
    if not user or not user.is_authenticated:
        return result
    if user.is_superuser:
        return {svc: {a: True for a in acts} for svc, acts in PERMISSION_CATALOG.items()}
    from .models import RolePolicy
    group_names = set(user.groups.values_list("name", flat=True))
    policies = list(RolePolicy.objects.filter(name__in=group_names)) if group_names else []
    if not policies:
        # Legacy coarse groups (no matrix configured yet) keep broad staff access.
        return {svc: {a: True for a in acts} for svc, acts in PERMISSION_CATALOG.items()}
    for policy in policies:
        for svc, actions in (policy.matrix or {}).items():
            if svc in result:
                for action, enabled in (actions or {}).items():
                    if enabled and action in result[svc]:
                        result[svc][action] = True
    return result


def user_can(user, service: str, action: str) -> bool:
    return bool(effective_permissions(user).get(service, {}).get(action))


def require_action(request, service: str, action: str):
    """Return a 403 Response when the user's role matrix denies the action, else None.
    Superusers and legacy group-only staff (no policies) pass."""
    user = getattr(request, "user", None)
    if user is None or not user.is_authenticated:
        from rest_framework.response import Response
        return Response({"message": "Authentication required."}, status=401)
    if user_can(user, service, action):
        return None
    from rest_framework.response import Response
    return Response({"message": f"Your role does not permit {service}.{action}. Ask a Super Admin to update your role."}, status=403)
