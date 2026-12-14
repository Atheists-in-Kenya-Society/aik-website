from django.apps import AppConfig


class MembershipsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.memberships"

    def ready(self):
        from . import receivers  # noqa: F401  (activation on payment_paid)
