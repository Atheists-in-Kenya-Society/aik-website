from django.core.management.base import BaseCommand
from apps.events import services

class Command(BaseCommand):
    help = "Send due T-24h / T-2h SMS+email reminders for upcoming events (idempotent). Run hourly via cron."

    def handle(self, *args, **options):
        counts = services.send_due_reminders()
        self.stdout.write(f"Reminders sent: {counts}")
