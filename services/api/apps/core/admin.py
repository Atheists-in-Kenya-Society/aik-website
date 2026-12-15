from django.contrib import admin
from .models import StaffChallenge, StaffInvite, StaffSecurity

admin.site.register(StaffSecurity)
admin.site.register(StaffChallenge)
admin.site.register(StaffInvite)
from .models import AuditLog

@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("action", "detail", "created_at")
