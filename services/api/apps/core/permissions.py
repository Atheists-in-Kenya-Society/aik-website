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
