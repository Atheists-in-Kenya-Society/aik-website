from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from apps.core.permissions import ALL_STAFF_GROUPS

class Command(BaseCommand):
    help = "Create AIK staff role groups (assign users to these in Django Admin)."

    def handle(self, *args, **options):
        created = []
        for name in ALL_STAFF_GROUPS:
            _, was = Group.objects.get_or_create(name=name)
            if was:
                created.append(name)
        self.stdout.write(f"Created roles: {created or 'none (all exist)'}")
