from django.core.management.base import BaseCommand
from apps.memberships import services

class Command(BaseCommand):
    help = "Send 30d/7d membership renewal reminders and expire overdue members. Run daily via cron."

    def handle(self, *args, **options):
        counts = services.send_renewal_reminders()
        self.stdout.write(f"Renewal reminders: {counts}")
