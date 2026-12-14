from django.core.management.base import BaseCommand
from apps.events import services

class Command(BaseCommand):
    help = "Create upcoming Godless Corner / Atheist Wednesday instances (idempotent). Run monthly via cron."

    def handle(self, *args, **options):
        created = services.generate_recurring_events()
        self.stdout.write(f"Created {created} recurring event(s).")
