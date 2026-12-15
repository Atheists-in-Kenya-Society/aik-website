from django.apps import AppConfig


class EventsConfig(AppConfig):
    def ready(self):
        from . import receivers  # noqa: F401
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.events"
