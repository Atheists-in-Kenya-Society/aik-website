from django.contrib import admin
from .models import Article, Enquiry, Subscriber

@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "is_published", "published_at")
    prepopulated_fields = {"slug": ("title",)}

@admin.register(Subscriber)
class SubscriberAdmin(admin.ModelAdmin):
    list_display = ("email", "status", "sms_opt_in")

@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ("type", "name", "subject", "status", "created_at")
