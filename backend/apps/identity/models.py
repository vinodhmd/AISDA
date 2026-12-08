import uuid

from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.db import models

PHOTO_MAX_BYTES = 2 * 1024 * 1024
PHOTO_EXTENSIONS = ('.jpg', '.jpeg')
JPEG_SIGNATURE = b'\xff\xd8\xff'

phone_validator = RegexValidator(
    r'^\+?[0-9][0-9 ()-]{5,18}[0-9]$',
    'Enter a valid phone number (digits, spaces, "+", "-", "(", ")").',
)


def validate_jpeg_photo(file):
    if file.size > PHOTO_MAX_BYTES:
        raise ValidationError('Photo must be 2 MB or smaller.', code='photo_too_large')
    if not file.name.lower().endswith(PHOTO_EXTENSIONS):
        raise ValidationError('Only JPEG (.jpg, .jpeg) files are allowed.', code='photo_invalid_type')
    content_type = getattr(file, 'content_type', None)
    if content_type is not None and content_type != 'image/jpeg':
        raise ValidationError('Only JPEG (.jpg, .jpeg) files are allowed.', code='photo_invalid_type')
    file.seek(0)
    header = file.read(len(JPEG_SIGNATURE))
    file.seek(0)
    if header != JPEG_SIGNATURE:
        raise ValidationError('The file is not a valid JPEG image.', code='photo_invalid_type')


def user_photo_path(instance, filename):
    return f'user_photos/{uuid.uuid4().hex}.jpg'


class AccessLevel(models.TextChoices):
    ADMIN = 'admin', 'Admin'
    STANDARD = 'standard', 'Standard User'
    VIEWER = 'viewer', 'Viewer'


ROLE_BUNDLE_PERMISSIONS = {
    AccessLevel.ADMIN: {
        'platform.users.manage',
        'platform.roles.manage',
        'integrations.configure',
        'ai.configure',
        'audit.view',
        'project.create',
        'project.read',
        'results.read',
        'report.export',
    },
    AccessLevel.STANDARD: {
        'project.read',
        'requirement.write',
        'testcase.write',
        'script.write',
        'defect.write',
        'ai.generate',
        'pipeline.trigger',
        'results.read',
        'report.export',
    },
    AccessLevel.VIEWER: {
        'project.read',
        'results.read',
        'report.export',
    },
}


class User(AbstractUser):
    access_level = models.CharField(
        max_length=16,
        choices=AccessLevel.choices,
        default=AccessLevel.VIEWER,
    )
    phone = models.CharField(max_length=20, blank=True, validators=[phone_validator])
    address = models.TextField(max_length=500, blank=True)
    photo = models.FileField(upload_to=user_photo_path, blank=True, validators=[validate_jpeg_photo])

    @property
    def portal(self):
        return {
            AccessLevel.ADMIN: 'admin',
            AccessLevel.STANDARD: 'workspace',
            AccessLevel.VIEWER: 'view',
        }[self.access_level]

    def bundle_permissions(self):
        if not self.is_active:
            return set()
        return set(ROLE_BUNDLE_PERMISSIONS.get(self.access_level, set()))
