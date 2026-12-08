from django.contrib import admin

from .models import AIModel, AIProviderConnection, AIUsageRecord, PhaseTopic, UserAIConnection


@admin.register(AIProviderConnection)
class AIProviderConnectionAdmin(admin.ModelAdmin):
    list_display = ('name', 'provider', 'model', 'is_default', 'status', 'last_tested_at')
    list_filter = ('provider', 'status')
    readonly_fields = ('api_key_last4', 'status', 'status_message', 'last_tested_at', 'created_by', 'created_at', 'updated_at')
    exclude = ('encrypted_api_key',)


@admin.register(AIModel)
class AIModelAdmin(admin.ModelAdmin):
    list_display = ('name', 'provider', 'cost_tier', 'access')
    list_filter = ('provider', 'access')
    search_fields = ('name', 'description')
    readonly_fields = ('key',)


@admin.register(UserAIConnection)
class UserAIConnectionAdmin(admin.ModelAdmin):
    list_display = ('user', 'provider', 'status', 'last_tested_at')
    list_filter = ('provider', 'status')
    readonly_fields = ('user', 'provider', 'base_url', 'api_version', 'api_key_last4', 'status', 'status_message',
                       'available_models', 'last_tested_at', 'created_at', 'updated_at')
    exclude = ('encrypted_api_key',)


@admin.register(AIUsageRecord)
class AIUsageRecordAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'user', 'provider', 'model', 'input_tokens', 'output_tokens')
    list_filter = ('provider',)
    readonly_fields = ('user', 'provider', 'model', 'input_tokens', 'output_tokens', 'created_at')


@admin.register(PhaseTopic)
class PhaseTopicAdmin(admin.ModelAdmin):
    list_display = ('text', 'methodology', 'phase', 'user', 'created_at')
    list_filter = ('domain', 'methodology')
    search_fields = ('text', 'phase')
