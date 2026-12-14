from django.core.management.base import BaseCommand
from apps.content import services

class Command(BaseCommand):
    help = "Email the weekly blog/statement digest to confirmed subscribers. Run weekly via cron."

    def handle(self, *args, **options):
        sent = services.send_weekly_digest()
        self.stdout.write(f"Digest emails queued: {sent}")
