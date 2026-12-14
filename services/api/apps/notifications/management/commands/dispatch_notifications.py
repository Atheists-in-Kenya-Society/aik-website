from django.core.management.base import BaseCommand
from apps.notifications import services

class Command(BaseCommand):
    help = "Attempt delivery of queued notifications. Run periodically via cron."

    def handle(self, *args, **options):
        counts = services.dispatch_pending()
        self.stdout.write(f"Dispatch result: {counts}")
