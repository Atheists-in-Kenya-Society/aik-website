"""Permanently delete accounts deactivated for more than 90 days."""
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.core.models import UserProfile


class Command(BaseCommand):
    help = "Delete user accounts that were deactivated over 90 days ago (with their member profiles)."

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(days=90)
        profiles = UserProfile.objects.filter(deactivated_at__lt=cutoff).select_related("user")
        purged = 0
        for profile in profiles:
            user = profile.user
            if user is None:
                profile.delete()
                continue
            # Member rows SET_NULL the user FK; remove them explicitly so no
            # personal member data survives the account deletion.
            from apps.memberships.models import Member
            Member.objects.filter(user=user).delete()
            username = user.username
            user.delete()
            purged += 1
            self.stdout.write(f"Purged deactivated account: {username}")
        self.stdout.write(self.style.SUCCESS(f"Purged {purged} deactivated account(s) older than 90 days."))
