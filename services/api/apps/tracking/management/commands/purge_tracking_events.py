from django.core.management.base import BaseCommand
from apps.tracking import services

class Command(BaseCommand):
    help = "Delete raw tracking events older than 365 days (retention policy). Run monthly via cron."

    def handle(self, *args, **options):
        deleted = services.purge_old_events()
        self.stdout.write(f"Purged {deleted} old tracking event(s).")
