import logging
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import (
    AIModel,
    AIProvider,
    AIProviderConnection,
    AIUsageRecord,
    ConnectionStatus,
    PhaseTopic,
    UserAIConnection,
)
from .providers import PROVIDER_SPECS, CheckResult, check_connection
from .serializers import (
    AIModelSerializer,
    AIProviderConnectionSerializer,
    AIStatusSerializer,
    AIUsageSummarySerializer,
    ConnectionTestSerializer,
    PhaseTopicSerializer,
    UserAIConnectionInputSerializer,
    UserAIConnectionSerializer,
)

audit_logger = logging.getLogger('aisda.audit')


class CanConfigureAI(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and 'ai.configure' in request.user.bundle_permissions())


class AIModelViewSet(viewsets.ModelViewSet):
    serializer_class = AIModelSerializer
    permission_classes = [IsAuthenticated, CanConfigureAI]
    lookup_field = 'key'
    http_method_names = ['get', 'patch']

    def get_queryset(self):
        queryset = AIModel.objects.all()
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(Q(name__icontains=search) | Q(description__icontains=search))
        provider = self.request.query_params.get('provider', '').strip()
        if provider:
            queryset = queryset.filter(provider=provider)
        return queryset

    def perform_update(self, serializer):
        model = serializer.save()
        audit_logger.info('ai.model.access_changed key=%s access=%s user=%s', model.key, model.access, self.request.user.pk)


class AIProviderConnectionViewSet(viewsets.ModelViewSet):
    serializer_class = AIProviderConnectionSerializer
    permission_classes = [IsAuthenticated, CanConfigureAI]
    queryset = AIProviderConnection.objects.all()
    http_method_names = ['get', 'post', 'patch', 'delete']

    def perform_create(self, serializer):
        connection = serializer.save()
        audit_logger.info('ai.connection.created id=%s provider=%s user=%s', connection.pk, connection.provider, self.request.user.pk)

    def perform_update(self, serializer):
        connection = serializer.save()
        audit_logger.info('ai.connection.updated id=%s fields=%s user=%s', connection.pk, sorted(serializer.validated_data), self.request.user.pk)

    def perform_destroy(self, instance):
        with transaction.atomic():
            was_default = instance.is_default
            pk = instance.pk
            instance.delete()
            if was_default:
                replacement = AIProviderConnection.objects.order_by('name').first()
                if replacement:
                    replacement.is_default = True
                    replacement.save(update_fields=['is_default'])
        audit_logger.info('ai.connection.deleted id=%s user=%s', pk, self.request.user.pk)

    @extend_schema(request=None, responses={200: ConnectionTestSerializer})
    @action(detail=True, methods=['post'])
    def test(self, request, pk=None):
        connection = self.get_object()
        catalog_model = AIModel.objects.filter(key=connection.model).first()
        if catalog_model and not catalog_model.is_enabled:
            result = CheckResult(False, f'Model "{catalog_model.name}" is disabled.')
        else:
            result = check_connection(connection)
        connection.status = ConnectionStatus.CONNECTED if result.ok else ConnectionStatus.FAILED
        connection.status_message = result.message[:500]
        connection.last_tested_at = timezone.now()
        connection.save(update_fields=['status', 'status_message', 'last_tested_at'])
        audit_logger.info('ai.connection.tested id=%s ok=%s user=%s', connection.pk, result.ok, request.user.pk)
        return Response(
            {
                'ok': result.ok,
                'message': result.message,
                'models': list(result.models[:200]),
                'connection': self.get_serializer(connection).data,
            }
        )


class AIProviderListView(APIView):
    permission_classes = [IsAuthenticated, CanConfigureAI]

    @extend_schema(
        responses={
            200: inline_serializer(
                'AIProviderOption',
                many=True,
                fields={
                    'value': serializers.CharField(),
                    'label': serializers.CharField(),
                    'default_base_url': serializers.CharField(),
                    'api_key_required': serializers.BooleanField(),
                    'base_url_required': serializers.BooleanField(),
                },
            )
        }
    )
    def get(self, request):
        return Response(
            [
                {
                    'value': provider.value,
                    'label': provider.label,
                    'default_base_url': PROVIDER_SPECS[provider].default_base_url,
                    'api_key_required': PROVIDER_SPECS[provider].api_key_required,
                    'base_url_required': PROVIDER_SPECS[provider].base_url_required,
                }
                for provider in AIProvider
            ]
        )


class AIStatusView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: AIStatusSerializer})
    def get(self, request):
        connection = AIProviderConnection.objects.filter(is_default=True).first()
        if connection is None:
            return Response({'configured': False, 'provider_label': '', 'model': '', 'status': ''})
        return Response(
            {
                'configured': True,
                'provider_label': connection.get_provider_display(),
                'model': connection.model,
                'status': connection.status,
            }
        )


def _connection_failed(message):
    return Response(
        {'error': {'code': 'connection_failed', 'message': message}},
        status=status.HTTP_400_BAD_REQUEST,
    )


class UserAIConnectionView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = 'ai_connect'

    def get_throttles(self):
        if self.request.method in ('PUT', 'POST'):
            return [ScopedRateThrottle()]
        return []

    @extend_schema(responses={200: UserAIConnectionSerializer, 404: None})
    def get(self, request):
        connection = UserAIConnection.objects.filter(user=request.user).first()
        if connection is None:
            return Response(
                {'error': {'code': 'not_connected', 'message': 'No AI service connected.'}},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(UserAIConnectionSerializer(connection).data)

    @extend_schema(request=UserAIConnectionInputSerializer, responses={200: UserAIConnectionSerializer})
    def put(self, request):
        serializer = UserAIConnectionInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        candidate = UserAIConnection(
            user=request.user, provider=data['provider'], base_url=data['base_url'], api_version=data['api_version']
        )
        candidate.set_api_key(data['api_key'])
        result = check_connection(candidate, allow_private=False)
        audit_logger.info('ai.user_connection.connect user=%s provider=%s ok=%s', request.user.pk, candidate.provider, result.ok)
        if not result.ok:
            return _connection_failed(result.message)

        connection, _ = UserAIConnection.objects.update_or_create(
            user=request.user,
            defaults={
                'provider': candidate.provider,
                'base_url': candidate.base_url,
                'api_version': candidate.api_version,
                'encrypted_api_key': candidate.encrypted_api_key,
                'api_key_last4': candidate.api_key_last4,
                'status': ConnectionStatus.CONNECTED,
                'status_message': result.message[:500],
                'available_models': list(result.model_details),
                'last_tested_at': timezone.now(),
            },
        )
        return Response(UserAIConnectionSerializer(connection).data)

    @extend_schema(request=None, responses={200: UserAIConnectionSerializer, 404: None})
    def post(self, request):
        connection = UserAIConnection.objects.filter(user=request.user).first()
        if connection is None:
            return Response(
                {'error': {'code': 'not_connected', 'message': 'No AI service connected.'}},
                status=status.HTTP_404_NOT_FOUND,
            )
        result = check_connection(connection, allow_private=False)
        connection.status = ConnectionStatus.CONNECTED if result.ok else ConnectionStatus.FAILED
        connection.status_message = result.message[:500]
        connection.last_tested_at = timezone.now()
        if result.ok:
            connection.available_models = list(result.model_details)
        connection.save(update_fields=['status', 'status_message', 'last_tested_at', 'available_models', 'updated_at'])
        audit_logger.info('ai.user_connection.refresh user=%s ok=%s', request.user.pk, result.ok)
        return Response(UserAIConnectionSerializer(connection).data)

    @extend_schema(responses={204: None})
    def delete(self, request):
        UserAIConnection.objects.filter(user=request.user).delete()
        audit_logger.info('ai.user_connection.disconnect user=%s', request.user.pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AIUsageSummaryView(APIView):
    permission_classes = [IsAuthenticated]
    WINDOW_HOURS = 24

    @extend_schema(responses={200: AIUsageSummarySerializer})
    def get(self, request):
        since = timezone.now() - timedelta(hours=self.WINDOW_HOURS)
        records = AIUsageRecord.objects.filter(user=request.user, created_at__gte=since)
        totals = records.aggregate(
            requests=Count('id'),
            input_tokens=Coalesce(Sum('input_tokens'), 0),
            output_tokens=Coalesce(Sum('output_tokens'), 0),
        )
        by_model = (
            records.values('provider', 'model')
            .annotate(requests=Count('id'), total_tokens=Sum(F('input_tokens') + F('output_tokens')))
            .order_by('-total_tokens', 'model')
        )
        last = AIUsageRecord.objects.filter(user=request.user).order_by('-created_at').values_list('created_at', flat=True).first()
        return Response(
            AIUsageSummarySerializer(
                {
                    'window_hours': self.WINDOW_HOURS,
                    'since': since,
                    **totals,
                    'total_tokens': totals['input_tokens'] + totals['output_tokens'],
                    'last_used_at': last,
                    'by_model': list(by_model),
                }
            ).data
        )


class PhaseTopicViewSet(viewsets.ModelViewSet):
    serializer_class = PhaseTopicSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'delete']

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return PhaseTopic.objects.none()
        queryset = PhaseTopic.objects.filter(user=self.request.user)
        for field in ('domain', 'methodology'):
            value = self.request.query_params.get(field, '').strip()
            if value:
                queryset = queryset.filter(**{field: value})
        return queryset

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
