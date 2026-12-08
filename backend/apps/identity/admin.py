from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class AISDAUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'access_level', 'is_active')
    list_filter = ('access_level', 'is_active')
    fieldsets = UserAdmin.fieldsets + (
        ('Profile', {'fields': ('phone', 'address', 'photo')}),
        ('Access', {'fields': ('access_level',)}),
    )
