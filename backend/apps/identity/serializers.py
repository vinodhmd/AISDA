from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import User, validate_jpeg_photo


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)


class MeSerializer(serializers.ModelSerializer):
    portal = serializers.CharField(read_only=True)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'access_level', 'portal', 'permissions']
        read_only_fields = fields

    def get_permissions(self, obj):
        return sorted(obj.bundle_permissions())


class ProfileSerializer(serializers.ModelSerializer):
    has_photo = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['username', 'first_name', 'last_name', 'email', 'phone', 'address', 'has_photo']
        read_only_fields = ['username', 'has_photo']

    def get_has_photo(self, obj) -> bool:
        return bool(obj.photo)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context['user'].check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate(self, attrs):
        try:
            validate_password(attrs['new_password'], self.context['user'])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})
        return attrs


class PhotoUploadSerializer(serializers.Serializer):
    photo = serializers.FileField(validators=[validate_jpeg_photo])
