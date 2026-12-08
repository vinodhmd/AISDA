from rest_framework import serializers

from .models import AIModel, AIProvider, AIProviderConnection, ConnectionStatus, PhaseTopic, UserAIConnection
from .providers import (
    PROVIDER_SPECS,
    ProviderURLError,
    detect_provider,
    effective_base_url,
    normalize_augment_credentials,
    validate_augment_tenant_url,
    validate_base_url,
)


class AIModelSerializer(serializers.ModelSerializer):
    provider_label = serializers.CharField(source='get_provider_display', read_only=True)
    effective_access = serializers.CharField(read_only=True)

    class Meta:
        model = AIModel
        fields = ['key', 'name', 'description', 'provider', 'provider_label', 'cost_tier', 'access', 'effective_access']
        read_only_fields = ['key', 'name', 'description', 'provider', 'provider_label', 'cost_tier']


class AIProviderConnectionSerializer(serializers.ModelSerializer):
    api_key = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=True, max_length=4096
    )
    has_api_key = serializers.BooleanField(read_only=True)
    is_default = serializers.BooleanField(required=False)
    api_key_masked = serializers.SerializerMethodField()
    provider_label = serializers.CharField(source='get_provider_display', read_only=True)
    effective_base_url = serializers.SerializerMethodField()

    class Meta:
        model = AIProviderConnection
        fields = [
            'id', 'name', 'provider', 'provider_label', 'base_url', 'effective_base_url', 'model', 'api_version',
            'api_key', 'has_api_key', 'api_key_masked', 'is_default', 'status', 'status_message',
            'last_tested_at', 'created_at', 'updated_at',
        ]
        read_only_fields = ['status', 'status_message', 'last_tested_at', 'created_at', 'updated_at']

    def get_api_key_masked(self, obj) -> str:
        return f'••••{obj.api_key_last4}' if obj.has_api_key else ''

    def get_effective_base_url(self, obj) -> str:
        return effective_base_url(obj.provider, obj.base_url)

    def validate(self, attrs):
        instance = self.instance
        provider = attrs.get('provider', instance.provider if instance else None)
        base_url = attrs.get('base_url', instance.base_url if instance else '')
        spec = PROVIDER_SPECS[provider]
        api_key = attrs.get('api_key')
        model = attrs.get('model', instance.model if instance else '')

        catalog_model = AIModel.objects.filter(key=model).first()
        if catalog_model and not catalog_model.is_enabled:
            raise serializers.ValidationError({'model': f'Model "{catalog_model.name}" is disabled.'})

        if provider == AIProvider.AUGMENT and api_key:
            try:
                api_key, base_url = normalize_augment_credentials(api_key, base_url)
            except ProviderURLError as exc:
                raise serializers.ValidationError({'api_key': str(exc)})
            attrs['api_key'], attrs['base_url'] = api_key, base_url

        if spec.base_url_required and not base_url:
            raise serializers.ValidationError({'base_url': 'A base URL is required for this provider.'})
        url = effective_base_url(provider, base_url)
        try:
            if provider == AIProvider.AUGMENT:
                validate_augment_tenant_url(url)
            else:
                validate_base_url(url)
        except ProviderURLError as exc:
            raise serializers.ValidationError({'base_url': str(exc)})

        has_existing_key = bool(instance and instance.has_api_key)
        endpoint_changed = bool(
            instance and (provider != instance.provider or url != effective_base_url(instance.provider, instance.base_url))
        )
        if endpoint_changed and has_existing_key and not api_key:
            raise serializers.ValidationError(
                {'api_key': 'Re-enter the API key when changing the provider or base URL.'}
            )
        if spec.api_key_required and not (api_key or (has_existing_key and api_key is None)):
            raise serializers.ValidationError({'api_key': 'An API key is required for this provider.'})
        return attrs

    def _apply(self, instance, validated_data):
        api_key = validated_data.pop('api_key', None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if api_key is not None:
            instance.set_api_key(api_key)
        if set(validated_data) & {'provider', 'base_url', 'model', 'api_version'} or api_key is not None:
            instance.status = ConnectionStatus.UNTESTED
            instance.status_message = ''
            instance.last_tested_at = None
        instance.save()
        return instance

    def create(self, validated_data):
        return self._apply(AIProviderConnection(created_by=self.context['request'].user), validated_data)

    def update(self, instance, validated_data):
        return self._apply(instance, validated_data)


class ConnectionTestSerializer(serializers.Serializer):
    ok = serializers.BooleanField()
    message = serializers.CharField()
    models = serializers.ListField(child=serializers.CharField())
    connection = AIProviderConnectionSerializer()


class AIStatusSerializer(serializers.Serializer):
    configured = serializers.BooleanField()
    provider_label = serializers.CharField(allow_blank=True)
    model = serializers.CharField(allow_blank=True)
    status = serializers.CharField(allow_blank=True)


USER_PROVIDER_CHOICES = [('auto', 'Auto-detect'), *AIProvider.choices]


class UserAIConnectionInputSerializer(serializers.Serializer):
    provider = serializers.ChoiceField(choices=USER_PROVIDER_CHOICES, default='auto')
    base_url = serializers.URLField(max_length=500, required=False, allow_blank=True, default='')
    api_version = serializers.CharField(max_length=32, required=False, allow_blank=True, default='')
    api_key = serializers.CharField(write_only=True, max_length=4096, trim_whitespace=True)

    def validate(self, attrs):
        if attrs['provider'] == 'auto':
            detected = detect_provider(attrs['api_key'])
            if detected is None:
                raise serializers.ValidationError(
                    {'provider': 'Could not detect the provider from this key. Select the provider.'}
                )
            attrs['provider'] = detected
        if attrs['provider'] == AIProvider.AUGMENT:
            try:
                attrs['api_key'], attrs['base_url'] = normalize_augment_credentials(attrs['api_key'], attrs['base_url'])
            except ProviderURLError as exc:
                raise serializers.ValidationError({'api_key': str(exc)})
            if not attrs['base_url']:
                raise serializers.ValidationError({'base_url': 'Enter your Augment tenant URL.'})
            try:
                validate_augment_tenant_url(attrs['base_url'])
            except ProviderURLError as exc:
                raise serializers.ValidationError({'base_url': str(exc)})
        elif PROVIDER_SPECS[attrs['provider']].base_url_required and not attrs['base_url']:
            raise serializers.ValidationError({'base_url': 'A base URL is required for this provider.'})
        return attrs


class AIModelInfoSerializer(serializers.Serializer):
    id = serializers.CharField()
    name = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    context_window = serializers.IntegerField(allow_null=True)


class UserAIConnectionSerializer(serializers.ModelSerializer):
    provider_label = serializers.CharField(source='get_provider_display', read_only=True)
    effective_base_url = serializers.SerializerMethodField()
    api_key_masked = serializers.SerializerMethodField()
    models = AIModelInfoSerializer(source='available_models', many=True, read_only=True)

    class Meta:
        model = UserAIConnection
        fields = [
            'provider', 'provider_label', 'effective_base_url', 'api_key_masked', 'status', 'status_message',
            'models', 'last_tested_at', 'updated_at',
        ]
        read_only_fields = fields

    def get_effective_base_url(self, obj) -> str:
        return effective_base_url(obj.provider, obj.base_url)

    def get_api_key_masked(self, obj) -> str:
        return f'••••{obj.api_key_last4}' if obj.has_api_key else ''


class AIUsageByModelSerializer(serializers.Serializer):
    provider = serializers.CharField()
    model = serializers.CharField()
    requests = serializers.IntegerField()
    total_tokens = serializers.IntegerField()


class AIUsageSummarySerializer(serializers.Serializer):
    window_hours = serializers.IntegerField()
    since = serializers.DateTimeField()
    requests = serializers.IntegerField()
    input_tokens = serializers.IntegerField()
    output_tokens = serializers.IntegerField()
    total_tokens = serializers.IntegerField()
    last_used_at = serializers.DateTimeField(allow_null=True)
    by_model = AIUsageByModelSerializer(many=True)


class PhaseTopicSerializer(serializers.ModelSerializer):
    class Meta:
        model = PhaseTopic
        fields = ['id', 'domain', 'methodology', 'phase', 'text', 'created_at']
        read_only_fields = ['id', 'created_at']
        validators = []

    def validate_phase(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('This field may not be blank.')
        return value

    def validate_text(self, value):
        value = ' '.join(value.split())
        if not value:
            raise serializers.ValidationError('Enter a topic.')
        return value

    def validate(self, attrs):
        existing = PhaseTopic.objects.filter(
            user=self.context['request'].user,
            domain=attrs['domain'],
            methodology=attrs['methodology'],
            phase=attrs['phase'],
        )
        if existing.filter(text__iexact=attrs['text']).exists():
            raise serializers.ValidationError({'text': 'This topic already exists for this phase.'})
        if existing.count() >= PhaseTopic.MAX_PER_PHASE:
            raise serializers.ValidationError({'text': f'A phase can have at most {PhaseTopic.MAX_PER_PHASE} custom topics.'})
        return attrs
