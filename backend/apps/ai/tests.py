import io
import json
import socket
import subprocess
import urllib.error
from datetime import timedelta
from unittest import mock

from cryptography.fernet import Fernet

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.identity.models import AccessLevel, User

from .models import (
    AIModel,
    AIProviderConnection,
    AIUsageRecord,
    ConnectionStatus,
    ModelAccess,
    PhaseTopic,
    UserAIConnection,
)

FAKE_KEY = 'test-key-not-real-1234'
PUBLIC_ADDR = [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('93.184.216.34', 443))]


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def json_response(payload):
    return FakeResponse(json.dumps(payload).encode())


@override_settings(AISDA_ENCRYPTION_KEY=Fernet.generate_key().decode())
@mock.patch('apps.ai.providers.socket.getaddrinfo', return_value=PUBLIC_ADDR)
class AIConfigurationApiTests(TestCase):
    def setUp(self):
        self.password = 'Str0ng-pass-123'
        self.admin = User.objects.create_user('a1', password=self.password, access_level=AccessLevel.ADMIN)
        User.objects.create_user('s1', password=self.password, access_level=AccessLevel.STANDARD)
        self.client = self._client('a1')

    def _client(self, username):
        client = APIClient(enforce_csrf_checks=True)
        client.get('/api/v1/auth/csrf/')
        client.post(
            '/api/v1/auth/login/',
            {'username': username, 'password': self.password},
            format='json',
            HTTP_X_CSRFTOKEN=client.cookies['csrftoken'].value,
        )
        return client

    def _send(self, method, path, data=None, client=None):
        client = client or self.client
        return getattr(client, method)(path, data, format='json', HTTP_X_CSRFTOKEN=client.cookies['csrftoken'].value)

    def _create(self, **overrides):
        data = {'name': 'Primary', 'provider': 'openai', 'model': 'gpt-6-sol', 'api_key': FAKE_KEY, **overrides}
        return self._send('post', '/api/v1/ai/connections/', data)

    def test_standard_user_cannot_configure_ai(self, _dns):
        standard = self._client('s1')
        self.assertEqual(standard.get('/api/v1/ai/connections/').status_code, 403)
        self.assertEqual(standard.get('/api/v1/ai/models/').status_code, 403)
        self.assertEqual(standard.get('/api/v1/ai/status/').status_code, 200)

    def test_api_key_is_encrypted_and_never_returned(self, _dns):
        response = self._create()
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertNotIn('api_key', body)
        self.assertNotIn(FAKE_KEY, json.dumps(body))
        self.assertEqual(body['api_key_masked'], '••••1234')
        self.assertTrue(body['is_default'])
        connection = AIProviderConnection.objects.get()
        self.assertNotIn(FAKE_KEY, connection.encrypted_api_key)
        self.assertEqual(connection.get_api_key(), FAKE_KEY)

    def test_api_key_required_for_hosted_provider(self, _dns):
        response = self._create(api_key='')
        self.assertEqual(response.status_code, 400)
        self.assertIn('api_key', response.json())

    def test_changing_endpoint_requires_reentering_key(self, _dns):
        pk = self._create(provider='openai_compatible', base_url='https://llm.example.com/v1').json()['id']
        response = self._send('patch', f'/api/v1/ai/connections/{pk}/', {'base_url': 'https://other.example.com/v1'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('api_key', response.json())

    def test_rejects_insecure_and_link_local_urls(self, dns):
        response = self._create(provider='openai_compatible', base_url='http://llm.example.com/v1')
        self.assertIn('base_url', response.json())
        dns.return_value = [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('169.254.169.254', 443))]
        response = self._create(provider='openai_compatible', base_url='https://metadata.example.com')
        self.assertIn('base_url', response.json())

    def test_localhost_http_allowed_for_local_models(self, dns):
        dns.return_value = [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('127.0.0.1', 11434))]
        response = self._create(provider='openai_compatible', base_url='http://localhost:11434/v1', api_key='')
        self.assertEqual(response.status_code, 201)

    def test_successful_connection_test(self, _dns):
        pk = self._create().json()['id']
        with mock.patch('apps.ai.providers._opener.open', return_value=json_response({'data': [{'id': 'gpt-6-sol'}]})) as opened:
            response = self._send('post', f'/api/v1/ai/connections/{pk}/test/')
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body['ok'])
        self.assertEqual(body['connection']['status'], ConnectionStatus.CONNECTED)
        request = opened.call_args.args[0]
        self.assertEqual(request.full_url, 'https://api.openai.com/v1/models')
        self.assertEqual(request.get_header('Authorization'), f'Bearer {FAKE_KEY}')

    def test_anthropic_uses_provider_headers(self, _dns):
        pk = self._create(provider='anthropic', model='claude-opus-5-5').json()['id']
        with mock.patch('apps.ai.providers._opener.open', return_value=json_response({'data': []})) as opened:
            self._send('post', f'/api/v1/ai/connections/{pk}/test/')
        request = opened.call_args.args[0]
        self.assertEqual(request.get_header('X-api-key'), FAKE_KEY)
        self.assertIsNone(request.get_header('Authorization'))

    def test_failed_authentication_does_not_leak_key(self, _dns):
        pk = self._create().json()['id']
        error = urllib.error.HTTPError('https://api.openai.com/v1/models', 401, 'Unauthorized', {}, io.BytesIO(FAKE_KEY.encode()))
        with mock.patch('apps.ai.providers._opener.open', side_effect=error):
            body = self._send('post', f'/api/v1/ai/connections/{pk}/test/').json()
        self.assertFalse(body['ok'])
        self.assertIn('Authentication failed', body['message'])
        self.assertNotIn(FAKE_KEY, json.dumps(body))
        self.assertEqual(AIProviderConnection.objects.get().status, ConnectionStatus.FAILED)

    def test_only_one_default_and_default_reassigned_on_delete(self, _dns):
        first = self._create().json()['id']
        second = self._create(name='Secondary', is_default=True).json()['id']
        self.assertFalse(AIProviderConnection.objects.get(pk=first).is_default)
        self._send('delete', f'/api/v1/ai/connections/{second}/')
        self.assertTrue(AIProviderConnection.objects.get(pk=first).is_default)

    def test_model_catalog_is_seeded_and_searchable(self, _dns):
        self.assertEqual(AIModel.objects.count(), 46)
        names = [m['name'] for m in self.client.get('/api/v1/ai/models/', {'search': 'sonnet 4.6'}).json()]
        self.assertEqual(names, ['Sonnet 4.6', 'Sonnet 4.6 (500K)'])
        providers = {m['provider'] for m in self.client.get('/api/v1/ai/models/', {'provider': 'google_gemini'}).json()}
        self.assertEqual(providers, {'google_gemini'})

    def test_model_access_override(self, _dns):
        response = self._send('patch', '/api/v1/ai/models/gpt-6-sol/', {'access': 'disabled', 'name': 'Renamed'})
        self.assertEqual(response.status_code, 200)
        model = AIModel.objects.get(key='gpt-6-sol')
        self.assertEqual((model.access, model.name), (ModelAccess.DISABLED, 'GPT-6 Sol'))
        self.assertIn('model', self._create().json())

    @override_settings(AI_MODEL_DEFAULT_ACCESS='disabled')
    def test_default_access_follows_platform_setting(self, _dns):
        body = self.client.get('/api/v1/ai/models/', {'search': 'GPT-6 Sol'}).json()[0]
        self.assertEqual((body['access'], body['effective_access']), ('default', 'disabled'))

    def test_status_reports_default_connection_without_secrets(self, _dns):
        self._create()
        body = self._client('s1').get('/api/v1/ai/status/').json()
        self.assertEqual(body, {'configured': True, 'provider_label': 'OpenAI', 'model': 'gpt-6-sol', 'status': 'untested'})


@override_settings(AISDA_ENCRYPTION_KEY=Fernet.generate_key().decode())
@mock.patch('apps.ai.providers.socket.getaddrinfo', return_value=PUBLIC_ADDR)
class UserAIConnectionApiTests(TestCase):
    URL = '/api/v1/me/ai-connection/'

    def setUp(self):
        cache.clear()
        self.password = 'Str0ng-pass-123'
        self.viewer = User.objects.create_user('v1', password=self.password, access_level=AccessLevel.VIEWER)
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.get('/api/v1/auth/csrf/')
        self.client.post(
            '/api/v1/auth/login/',
            {'username': 'v1', 'password': self.password},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )

    def _token(self):
        return self.client.cookies['csrftoken'].value

    def _connect(self, payload, response=None, side_effect=None):
        with mock.patch('apps.ai.providers._opener.open', return_value=response, side_effect=side_effect) as opened:
            result = self.client.put(self.URL, payload, format='json', HTTP_X_CSRFTOKEN=self._token())
        return result, opened

    def test_requires_authentication(self, _dns):
        self.assertEqual(APIClient().get(self.URL).status_code, 403)

    def test_not_connected_returns_404(self, _dns):
        self.assertEqual(self.client.get(self.URL).status_code, 404)

    def test_connect_detects_provider_and_lists_models(self, _dns):
        payload = {'data': [
            {'id': 'claude-b', 'display_name': 'Claude B', 'type': 'model'},
            {'id': 'claude-a', 'display_name': 'Claude A', 'type': 'model'},
        ]}
        response, opened = self._connect({'api_key': 'sk-ant-' + FAKE_KEY}, json_response(payload))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['provider'], 'anthropic')
        self.assertEqual(body['status'], 'connected')
        self.assertEqual([m['id'] for m in body['models']], ['claude-a', 'claude-b'])
        self.assertEqual(body['models'][0]['name'], 'Claude A')
        self.assertEqual(body['api_key_masked'], '••••1234')
        self.assertNotIn(FAKE_KEY, json.dumps(body))
        request = opened.call_args.args[0]
        self.assertEqual(request.full_url, 'https://api.anthropic.com/v1/models?limit=1000')
        self.assertEqual(self.client.get(self.URL).json()['models'], body['models'])

    def test_gemini_model_details(self, _dns):
        payload = {'models': [{'name': 'models/gemini-x', 'displayName': 'Gemini X', 'description': 'Fast',
                               'inputTokenLimit': 1048576}]}
        body = self._connect({'api_key': 'AIza' + FAKE_KEY}, json_response(payload))[0].json()
        self.assertEqual(body['provider'], 'google_gemini')
        self.assertEqual(body['models'], [{'id': 'gemini-x', 'name': 'Gemini X', 'description': 'Fast',
                                           'context_window': 1048576}])

    def test_failed_connection_is_not_saved(self, _dns):
        error = urllib.error.HTTPError('https://api.openai.com/v1/models', 401, 'Unauthorized', {}, io.BytesIO())
        response, _ = self._connect({'api_key': 'sk-' + FAKE_KEY}, side_effect=error)
        self.assertEqual(response.status_code, 400)
        self.assertIn('Authentication failed', response.json()['error']['message'])
        self.assertFalse(UserAIConnection.objects.exists())

    def test_unknown_key_format_requires_provider(self, _dns):
        response, opened = self._connect({'api_key': FAKE_KEY})
        self.assertEqual(response.status_code, 400)
        self.assertIn('provider', response.json())
        opened.assert_not_called()

    def test_users_cannot_target_private_networks(self, dns):
        dns.return_value = [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('10.0.0.5', 443))]
        response, opened = self._connect(
            {'provider': 'openai_compatible', 'base_url': 'https://internal.example.com/v1', 'api_key': FAKE_KEY}
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('Private', response.json()['error']['message'])
        opened.assert_not_called()
        response, _ = self._connect(
            {'provider': 'openai_compatible', 'base_url': 'http://localhost:11434/v1', 'api_key': FAKE_KEY}
        )
        self.assertEqual(response.status_code, 400)

    def test_connections_are_per_user(self, _dns):
        self._connect({'api_key': 'sk-' + FAKE_KEY}, json_response({'data': [{'id': 'gpt-x', 'owned_by': 'openai'}]}))
        other = User.objects.create_user('v2', password=self.password)
        client = APIClient()
        client.force_authenticate(other)
        self.assertEqual(client.get(self.URL).status_code, 404)
        connection = UserAIConnection.objects.get(user=self.viewer)
        self.assertEqual(connection.get_api_key(), 'sk-' + FAKE_KEY)
        self.assertNotIn(FAKE_KEY, connection.encrypted_api_key)

    def test_refresh_and_disconnect(self, _dns):
        self._connect({'api_key': 'sk-' + FAKE_KEY}, json_response({'data': [{'id': 'gpt-x'}]}))
        with mock.patch('apps.ai.providers._opener.open', return_value=json_response({'data': [{'id': 'gpt-y'}]})):
            body = self.client.post(self.URL, HTTP_X_CSRFTOKEN=self._token()).json()
        self.assertEqual([m['id'] for m in body['models']], ['gpt-y'])
        self.assertEqual(self.client.delete(self.URL, HTTP_X_CSRFTOKEN=self._token()).status_code, 204)
        self.assertFalse(UserAIConnection.objects.exists())

    def _augment(self, payload, stdout, returncode=0):
        completed = subprocess.CompletedProcess(args=[], returncode=returncode, stdout=stdout, stderr='')
        with override_settings(AUGGIE_EXECUTABLE='auggie-test'), \
                mock.patch('apps.ai.providers.subprocess.run', return_value=completed) as run:
            response = self.client.put(self.URL, payload, format='json', HTTP_X_CSRFTOKEN=self._token())
        return response, run

    AUGGIE_OK = json.dumps({'registryAvailable': True, 'defaultModelId': 'claude-opus-5-5', 'models': [
        {'provider': 'augment', 'id': 'claude-opus-5-5', 'shortName': 'opus-5.5', 'displayName': 'Claude Opus 5.5',
         'selectableEffortLevels': ['low', 'high']},
        {'provider': 'augment', 'id': 'butler_a', 'shortName': 'prism-a', 'displayName': 'Prism (Claude)'},
    ]})

    def test_augment_session_json_connects_and_lists_models(self, _dns):
        session = json.dumps({'accessToken': FAKE_KEY, 'tenantURL': 'https://d1.api.augmentcode.com/', 'scopes': ['read']})
        response, run = self._augment({'api_key': session}, self.AUGGIE_OK)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['provider'], 'augment')
        self.assertEqual([m['id'] for m in body['models']], ['butler_a', 'claude-opus-5-5'])
        self.assertEqual(body['models'][1]['description'], 'Short name: opus-5.5 · Effort: low, high')
        self.assertIn('default: claude-opus-5-5', body['status_message'])
        self.assertNotIn(FAKE_KEY, json.dumps(body))
        args, kwargs = run.call_args
        self.assertEqual(args[0], ['auggie-test', 'model', 'list', '--json'])
        self.assertNotIn(FAKE_KEY, ' '.join(args[0]))
        env_session = json.loads(kwargs['env']['AUGMENT_SESSION_AUTH'])
        self.assertEqual(env_session['accessToken'], FAKE_KEY)
        self.assertEqual(kwargs['env']['HOME'], kwargs['cwd'])
        connection = UserAIConnection.objects.get()
        self.assertEqual(connection.get_api_key(), FAKE_KEY)
        self.assertEqual(connection.base_url, 'https://d1.api.augmentcode.com/')

    def test_augment_token_with_tenant_url(self, _dns):
        response, _ = self._augment(
            {'provider': 'augment', 'api_key': FAKE_KEY, 'base_url': 'https://d1.api.augmentcode.com'}, self.AUGGIE_OK
        )
        self.assertEqual(response.status_code, 200)

    def test_augment_invalid_token_is_not_saved(self, _dns):
        stdout = json.dumps({'registryAvailable': False, 'models': []})
        response, _ = self._augment(
            {'provider': 'augment', 'api_key': FAKE_KEY, 'base_url': 'https://d1.api.augmentcode.com'}, stdout
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('Authentication failed', response.json()['error']['message'])
        self.assertFalse(UserAIConnection.objects.exists())

    def test_augment_tenant_must_be_augment_domain(self, _dns):
        response, run = self._augment(
            {'provider': 'augment', 'api_key': FAKE_KEY, 'base_url': 'https://evil.example.com'}, self.AUGGIE_OK
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('base_url', response.json())
        run.assert_not_called()

    def test_augment_requires_cli_on_server(self, _dns):
        with override_settings(AUGGIE_EXECUTABLE=''), mock.patch('apps.ai.providers.shutil.which', return_value=None):
            response = self.client.put(
                self.URL,
                {'provider': 'augment', 'api_key': FAKE_KEY, 'base_url': 'https://d1.api.augmentcode.com'},
                format='json',
                HTTP_X_CSRFTOKEN=self._token(),
            )
        self.assertEqual(response.status_code, 400)
        self.assertIn('Auggie CLI is not installed', response.json()['error']['message'])


class AIUsageSummaryApiTests(TestCase):
    URL = '/api/v1/me/ai-usage/'

    def setUp(self):
        self.user = User.objects.create_user('u1', password='Str0ng-pass-123')
        self.other = User.objects.create_user('u2', password='Str0ng-pass-123')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def _record(self, user, model, input_tokens, output_tokens, hours_ago=0):
        record = AIUsageRecord.objects.create(
            user=user, provider='augment', model=model, input_tokens=input_tokens, output_tokens=output_tokens
        )
        AIUsageRecord.objects.filter(pk=record.pk).update(created_at=timezone.now() - timedelta(hours=hours_ago))

    def test_requires_authentication(self):
        self.assertEqual(APIClient().get(self.URL).status_code, 403)

    def test_empty_usage(self):
        body = self.client.get(self.URL).json()
        self.assertEqual((body['window_hours'], body['requests'], body['total_tokens']), (24, 0, 0))
        self.assertIsNone(body['last_used_at'])
        self.assertEqual(body['by_model'], [])

    def test_sums_only_own_usage_in_last_24_hours(self):
        self._record(self.user, 'claude-opus-5-5', 1000, 200, hours_ago=1)
        self._record(self.user, 'claude-opus-5-5', 500, 100, hours_ago=2)
        self._record(self.user, 'gpt-6-sol', 50, 50, hours_ago=3)
        self._record(self.user, 'gpt-6-sol', 9999, 9999, hours_ago=30)
        self._record(self.other, 'gpt-6-sol', 7777, 7777, hours_ago=1)
        body = self.client.get(self.URL).json()
        self.assertEqual(body['requests'], 3)
        self.assertEqual((body['input_tokens'], body['output_tokens'], body['total_tokens']), (1550, 350, 1900))
        self.assertEqual(
            [(m['model'], m['requests'], m['total_tokens']) for m in body['by_model']],
            [('claude-opus-5-5', 2, 1800), ('gpt-6-sol', 1, 100)],
        )
        self.assertIsNotNone(body['last_used_at'])


class PhaseTopicApiTests(TestCase):
    URL = '/api/v1/me/phase-topics/'
    BASE = {'domain': 'software-development', 'methodology': 'sdlc', 'phase': 'Planning'}

    def setUp(self):
        self.password = 'Str0ng-pass-123'
        self.user = User.objects.create_user('t1', password=self.password)
        self.other = User.objects.create_user('t2', password=self.password)
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.get('/api/v1/auth/csrf/')
        self.client.post(
            '/api/v1/auth/login/',
            {'username': 't1', 'password': self.password},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )

    def _token(self):
        return self.client.cookies['csrftoken'].value

    def _add(self, text, **overrides):
        return self.client.post(self.URL, {**self.BASE, 'text': text, **overrides}, format='json', HTTP_X_CSRFTOKEN=self._token())

    def test_requires_authentication(self):
        self.assertEqual(APIClient().get(self.URL).status_code, 403)

    def test_add_list_and_delete_topic(self):
        response = self._add('  Vendor   evaluation ')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()['text'], 'Vendor evaluation')
        self._add('Budget sign-off', methodology='kanban', phase='Backlog')
        listed = self.client.get(self.URL, {'methodology': 'sdlc'}).json()
        self.assertEqual([t['text'] for t in listed], ['Vendor evaluation'])
        topic_id = response.json()['id']
        self.assertEqual(self.client.delete(f'{self.URL}{topic_id}/', HTTP_X_CSRFTOKEN=self._token()).status_code, 204)
        self.assertFalse(PhaseTopic.objects.filter(pk=topic_id).exists())

    def test_rejects_blank_duplicate_and_too_many(self):
        self.assertEqual(self._add('   ').status_code, 400)
        self._add('Risk review')
        self.assertIn('text', self._add('risk REVIEW').json())
        for i in range(PhaseTopic.MAX_PER_PHASE - 1):
            self._add(f'Topic {i}')
        self.assertIn('at most', self._add('One too many').json()['text'][0])

    def test_rejects_invalid_keys(self):
        self.assertIn('methodology', self._add('X', methodology='not a slug!').json())

    def test_topics_are_private_per_user(self):
        other_topic = PhaseTopic.objects.create(user=self.other, text='Secret', **self.BASE)
        self.assertEqual(self.client.get(self.URL).json(), [])
        response = self.client.delete(f'{self.URL}{other_topic.pk}/', HTTP_X_CSRFTOKEN=self._token())
        self.assertEqual(response.status_code, 404)
        self.assertTrue(PhaseTopic.objects.filter(pk=other_topic.pk).exists())

    def test_user_field_cannot_be_overridden(self):
        response = self._add('Mine', user=self.other.pk)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(PhaseTopic.objects.get(pk=response.json()['id']).user, self.user)
