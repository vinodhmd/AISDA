import os

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.identity.models import AccessLevel, User

DEMO_USERS = [
    ('admin', 'Admin', AccessLevel.ADMIN, 'AISDA_DEMO_ADMIN_PASSWORD', 'Admin@AISDA2026'),
    ('standard', 'Standard', AccessLevel.STANDARD, 'AISDA_DEMO_STANDARD_PASSWORD', 'Standard@AISDA2026'),
    ('viewer', 'Viewer', AccessLevel.VIEWER, 'AISDA_DEMO_VIEWER_PASSWORD', 'Viewer@AISDA2026'),
]


class Command(BaseCommand):
    help = 'Create or reset local demo users for Admin, Standard User and Viewer (development only).'

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError('seed_demo_users is only allowed when DEBUG is enabled.')
        for username, first_name, level, env_name, default_password in DEMO_USERS:
            user, created = User.objects.get_or_create(username=username)
            user.first_name = first_name
            user.email = f'{username}@aisda.local'
            user.access_level = level
            user.is_active = True
            user.is_staff = level == AccessLevel.ADMIN
            user.set_password(os.environ.get(env_name, default_password))
            user.save()
            self.stdout.write(f"{'Created' if created else 'Updated'} {username} ({level.label})")
