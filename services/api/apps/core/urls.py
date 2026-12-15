from django.urls import path

from .role_views import (BackupExportView, MyPermissionsView, PublicSettingsView, RoleListCreateView,
                         SecurityAuditView,
                         StaffSettingsView, SystemInfoView)
from .staff_auth import (RotateTokenView, StaffDirectoryView, StaffInviteAcceptView, StaffInviteView,
                         StaffProfileView,
                         StaffLoginView, StaffSecurityView, StaffVerifyView)

urlpatterns = [
    path("staff/", StaffLoginView.as_view(), name="staff-login-root"),
    path("staff/login/", StaffLoginView.as_view(), name="staff-login"),
    path("staff/verify/", StaffVerifyView.as_view(), name="staff-verify"),
    path("staff/security/", StaffSecurityView.as_view(), name="staff-security"),
    path("staff/invites/", StaffInviteView.as_view(), name="staff-invites"),
    path("staff/invites/accept/", StaffInviteAcceptView.as_view(), name="staff-invite-accept"),
    path("staff/directory/", StaffDirectoryView.as_view(), name="staff-directory"),
    path("staff/profile/", StaffProfileView.as_view(), name="staff-profile"),
    path("staff/rotate-token/", RotateTokenView.as_view(), name="staff-rotate-token"),
    path("staff/my-permissions/", MyPermissionsView.as_view(), name="staff-my-permissions"),
    path("staff/roles/", RoleListCreateView.as_view(), name="staff-roles"),
    path("staff/site-settings/", StaffSettingsView.as_view(), name="staff-site-settings"),
    path("site-settings/public/", PublicSettingsView.as_view(), name="site-settings-public"),
    path("staff/system-info/", SystemInfoView.as_view(), name="staff-system-info"),
    path("staff/security-audit/", SecurityAuditView.as_view(), name="staff-security-audit"),
    path("staff/backup-export/", BackupExportView.as_view(), name="staff-backup-export"),
]
