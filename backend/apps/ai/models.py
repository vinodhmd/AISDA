from django.conf import settings
from django.db import models, transaction

from . import crypto


class AIProvider(models.TextChoices):
    OPENAI = 'openai', 'OpenAI'
    ANTHROPIC = 'anthropic', 'Anthropic'
    AZURE_OPENAI = 'azure_openai', 'Azure OpenAI'
    GOOGLE_GEMINI = 'google_gemini', 'Google Gemini'
    OPENAI_COMPATIBLE = 'openai_compatible', 'OpenAI-compatible (Ollama, LM Studio, vLLM, OpenRouter, ...)'
    AUGMENT = 'augment', 'Augment (Auggie / Cosmos)'


class ConnectionStatus(models.TextChoices):
    UNTESTED = 'untested', 'Not tested'
    CONNECTED = 'connected', 'Connected'
    FAILED = 'failed', 'Failed'


class ModelAccess(models.TextChoices):
    DEFAULT = 'default', 'Default'
    ENABLED = 'enabled', 'Enabled'
    DISABLED = 'disabled', 'Disabled'


class AIModel(models.Model):
    key = models.SlugField(max_length=100, unique=True)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=300, blank=True)
    provider = models.CharField(max_length=32, choices=AIProvider.choices)
    cost_tier = models.PositiveSmallIntegerField(default=1)
    access = models.CharField(max_length=16, choices=ModelAccess.choices, default=ModelAccess.DEFAULT)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name

    @property
    def effective_access(self):
        if self.access == ModelAccess.DEFAULT:
            return settings.AI_MODEL_DEFAULT_ACCESS
        return self.access

    @property
    def is_enabled(self):
        return self.effective_access == ModelAccess.ENABLED


class EncryptedAPIKeyMixin:
    @property
    def has_api_key(self):
        return bool(self.encrypted_api_key)

    def set_api_key(self, value: str):
        if value:
            self.encrypted_api_key = crypto.encrypt(value)
            self.api_key_last4 = value[-4:]
        else:
            self.encrypted_api_key = ''
            self.api_key_last4 = ''

    def get_api_key(self) -> str:
        return crypto.decrypt(self.encrypted_api_key) if self.encrypted_api_key else ''


class AIProviderConnection(EncryptedAPIKeyMixin, models.Model):
    name = models.CharField(max_length=100, unique=True)
    provider = models.CharField(max_length=32, choices=AIProvider.choices)
    base_url = models.URLField(max_length=500, blank=True)
    model = models.CharField(max_length=200)
    api_version = models.CharField(max_length=32, blank=True)
    encrypted_api_key = models.TextField(blank=True, editable=False)
    api_key_last4 = models.CharField(max_length=4, blank=True, editable=False)
    is_default = models.BooleanField(default=False)
    status = models.CharField(max_length=16, choices=ConnectionStatus.choices, default=ConnectionStatus.UNTESTED)
    status_message = models.CharField(max_length=500, blank=True)
    last_tested_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name='+', editable=False
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(
                fields=['is_default'], condition=models.Q(is_default=True), name='ai_single_default_connection'
            ),
        ]

    def __str__(self):
        return f'{self.name} ({self.get_provider_display()})'

    def save(self, *args, **kwargs):
        with transaction.atomic():
            if not self.is_default and not AIProviderConnection.objects.exclude(pk=self.pk).filter(is_default=True).exists():
                self.is_default = True
            if self.is_default:
                AIProviderConnection.objects.exclude(pk=self.pk).filter(is_default=True).update(is_default=False)
            super().save(*args, **kwargs)


class UserAIConnection(EncryptedAPIKeyMixin, models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_connection')
    provider = models.CharField(max_length=32, choices=AIProvider.choices)
    base_url = models.URLField(max_length=500, blank=True)
    api_version = models.CharField(max_length=32, blank=True)
    encrypted_api_key = models.TextField(blank=True, editable=False)
    api_key_last4 = models.CharField(max_length=4, blank=True, editable=False)
    status = models.CharField(max_length=16, choices=ConnectionStatus.choices, default=ConnectionStatus.UNTESTED)
    status_message = models.CharField(max_length=500, blank=True)
    available_models = models.JSONField(default=list, blank=True)
    last_tested_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.user} ({self.get_provider_display()})'


class AIUsageRecord(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_usage')
    provider = models.CharField(max_length=32, choices=AIProvider.choices)
    model = models.CharField(max_length=200)
    input_tokens = models.PositiveIntegerField(default=0)
    output_tokens = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', 'created_at'])]

    def __str__(self):
        return f'{self.user} {self.model} {self.total_tokens} tokens'

    @property
    def total_tokens(self):
        return self.input_tokens + self.output_tokens


class PhaseTopic(models.Model):
    MAX_PER_PHASE = 20

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='phase_topics')
    domain = models.SlugField(max_length=50)
    methodology = models.SlugField(max_length=50)
    phase = models.CharField(max_length=100)
    text = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'domain', 'methodology', 'phase', 'text'], name='ai_unique_phase_topic'
            ),
        ]

    def __str__(self):
        return f'{self.methodology}/{self.phase}: {self.text}'
