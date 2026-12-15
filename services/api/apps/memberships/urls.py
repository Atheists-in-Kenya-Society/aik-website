from django.urls import path

from .views import (ApplyView, DraftCreateView, FeesView, MeReceiptsView, MeTicketsView, MeView,
                    MemberExportView, MemberListView, MemberStatusUpdateView, MemberStatusView,
                    RegisterAccountView, RenewView)

urlpatterns = [
    path("", MemberListView.as_view(), name="member-list"),
    path("draft/", DraftCreateView.as_view(), name="member-draft"),
    path("fees/", FeesView.as_view(), name="member-fees"),
    path("apply/", ApplyView.as_view(), name="member-apply"),
    path("register-account/", RegisterAccountView.as_view(), name="member-register-account"),
    path("me/", MeView.as_view(), name="member-me"),
    path("me/receipts/", MeReceiptsView.as_view(), name="member-me-receipts"),
    path("me/tickets/", MeTicketsView.as_view(), name="member-me-tickets"),
    path("me/renew/", RenewView.as_view(), name="member-renew"),
    path("export/", MemberExportView.as_view(), name="member-export"),
    path("<int:pk>/status/", MemberStatusUpdateView.as_view(), name="member-status-update"),
    path("<str:member_ref>/status/", MemberStatusView.as_view(), name="member-status"),
]
