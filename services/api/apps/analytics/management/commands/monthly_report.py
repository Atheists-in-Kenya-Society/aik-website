from django.core.management.base import BaseCommand
from apps.analytics import services

class Command(BaseCommand):
    help = "Print the staff monthly report, and email it to AIK_REPORT_EMAILS if set. Run monthly via cron."

    def handle(self, *args, **options):
        self.stdout.write(services.monthly_report_text())
        sent = services.send_monthly_report()
        if sent:
            self.stdout.write(f"Emailed to {sent} recipient(s).")
