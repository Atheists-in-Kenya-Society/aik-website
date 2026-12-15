from django.urls import path

from .staff_auth import (StaffDirectoryView, StaffInviteAcceptView, StaffInviteView,
                         StaffLoginView, StaffSecurityView, StaffVerifyView)

urlpatterns = [
    path("staff/", StaffLoginView.as_view(), name="staff-login-root"),
    path("staff/login/", StaffLoginView.as_view(), name="staff-login"),
    path("staff/verify/", StaffVerifyView.as_view(), name="staff-verify"),
    path("staff/security/", StaffSecurityView.as_view(), name="staff-security"),
    path("staff/invites/", StaffInviteView.as_view(), name="staff-invites"),
    path("staff/invites/accept/", StaffInviteAcceptView.as_view(), name="staff-invite-accept"),
    path("staff/directory/", StaffDirectoryView.as_view(), name="staff-directory"),
]
