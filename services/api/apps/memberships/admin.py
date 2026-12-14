from django.contrib import admin
from .models import Member

@admin.register(Member)
class MemberAdmin(admin.ModelAdmin):
    list_display = ("member_ref", "full_name", "phone", "membership_type", "status", "expiry_date")
    list_filter = ("status", "membership_type")
    search_fields = ("member_ref", "full_name", "email", "phone")
