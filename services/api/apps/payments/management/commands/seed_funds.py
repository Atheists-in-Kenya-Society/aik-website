from django.core.management.base import BaseCommand
from apps.payments import finance

class Command(BaseCommand):
    help = "Seed the default donation funds (coffee, media, sponsorship, mission, legal)."

    def handle(self, *args, **options):
        created = finance.seed_default_funds()
        self.stdout.write(f"Created {created} fund(s).")
