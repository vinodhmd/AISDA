import ipaddress
import json
import os
import shutil
import socket
import subprocess
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass

from django.conf import settings

from .models import AIProvider

REQUEST_TIMEOUT_SECONDS = 10
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
MAX_MODELS = 1000
LOCAL_HOSTS = {'localhost', '127.0.0.1', '::1', 'host.docker.internal'}
DEFAULT_AZURE_API_VERSION = '2024-10-21'
AUGGIE_TIMEOUT_SECONDS = 90
AUGMENT_HOST_SUFFIX = '.augmentcode.com'
AUGGIE_ENV_ALLOWLIST = (
    'PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'LANG',
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS',
)


@dataclass(frozen=True)
class ProviderSpec:
    default_base_url: str
    models_path: str
    api_key_required: bool
    base_url_required: bool


PROVIDER_SPECS = {
    AIProvider.OPENAI: ProviderSpec('https://api.openai.com/v1', '/models', True, False),
    AIProvider.ANTHROPIC: ProviderSpec('https://api.anthropic.com/v1', '/models', True, False),
    AIProvider.AZURE_OPENAI: ProviderSpec('', '/openai/models', True, True),
    AIProvider.GOOGLE_GEMINI: ProviderSpec('https://generativelanguage.googleapis.com/v1beta', '/models', True, False),
    AIProvider.OPENAI_COMPATIBLE: ProviderSpec('', '/models', False, True),
    AIProvider.AUGMENT: ProviderSpec('', '', True, True),
}


class ProviderURLError(ValueError):
    pass


@dataclass(frozen=True)
class CheckResult:
    ok: bool
    message: str
    models: tuple[str, ...] = ()
    model_details: tuple[dict, ...] = ()


def effective_base_url(provider: str, base_url: str) -> str:
    return (base_url or PROVIDER_SPECS[provider].default_base_url).rstrip('/')


def validate_base_url(url: str, allow_private: bool = True) -> None:
    parsed = urllib.parse.urlsplit(url)
    host = (parsed.hostname or '').lower()
    if parsed.scheme not in {'http', 'https'} or not host:
        raise ProviderURLError('Enter a valid http(s) URL.')
    if parsed.username or parsed.password:
        raise ProviderURLError('Do not put credentials in the URL; use the API key field.')
    if parsed.scheme == 'http' and not allow_private:
        raise ProviderURLError('Use https://.')
    if parsed.scheme == 'http' and host not in LOCAL_HOSTS and not settings.AI_ALLOW_INSECURE_HTTP:
        raise ProviderURLError('Use https:// (plain http is only allowed for localhost).')
    try:
        addresses = {info[4][0] for info in socket.getaddrinfo(host, parsed.port or 443, proto=socket.IPPROTO_TCP)}
    except socket.gaierror as exc:
        raise ProviderURLError(f'Host "{host}" could not be resolved.') from exc
    for address in addresses:
        ip = ipaddress.ip_address(address.split('%')[0])
        if ip.is_link_local or ip.is_multicast or ip.is_unspecified or ip.is_reserved:
            raise ProviderURLError('This address is not allowed for AI provider connections.')
        if not allow_private and (ip.is_private or ip.is_loopback):
            raise ProviderURLError('Private and local network addresses are not allowed.')


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def _request(provider: str, base_url: str, api_key: str, api_version: str):
    spec = PROVIDER_SPECS[provider]
    url = base_url + spec.models_path
    headers = {'Accept': 'application/json', 'User-Agent': 'AISDA/1.0'}
    params = {}
    if provider == AIProvider.ANTHROPIC:
        headers['x-api-key'] = api_key
        headers['anthropic-version'] = '2023-06-01'
        params['limit'] = 1000
    elif provider == AIProvider.AZURE_OPENAI:
        headers['api-key'] = api_key
        params['api-version'] = api_version or DEFAULT_AZURE_API_VERSION
    elif provider == AIProvider.GOOGLE_GEMINI:
        headers['x-goog-api-key'] = api_key
        params['pageSize'] = 1000
    elif api_key:
        headers['Authorization'] = f'Bearer {api_key}'
    if params:
        url += '?' + urllib.parse.urlencode(params)
    return urllib.request.Request(url, headers=headers, method='GET')


def _text(value, limit=300) -> str:
    return str(value)[:limit] if isinstance(value, (str, int, float)) else ''


def _parse_models(payload) -> tuple[dict, ...]:
    if not isinstance(payload, dict):
        return ()
    items = payload.get('data') or payload.get('models') or []
    models = {}
    for item in items[:MAX_MODELS] if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        model_id = _text(item.get('id') or item.get('name'), 200).removeprefix('models/')
        if not model_id:
            continue
        owner = _text(item.get('owned_by'), 100)
        context = item.get('inputTokenLimit') or item.get('context_length') or item.get('context_window')
        models[model_id] = {
            'id': model_id,
            'name': _text(item.get('display_name') or item.get('displayName') or item.get('name'), 200).removeprefix('models/'),
            'description': _text(item.get('description')) or (f'Owned by {owner}' if owner else ''),
            'context_window': context if isinstance(context, int) and context > 0 else None,
        }
    return tuple(models[key] for key in sorted(models))


def normalize_augment_credentials(api_key: str, base_url: str) -> tuple[str, str]:
    """Accept either a raw token plus tenant URL, or the session JSON printed by `auggie token print`."""
    if api_key.lstrip().startswith('{'):
        try:
            session = json.loads(api_key)
        except ValueError as exc:
            raise ProviderURLError('The session JSON could not be read.') from exc
        token = session.get('accessToken') if isinstance(session, dict) else None
        if not isinstance(token, str) or not token:
            raise ProviderURLError('The session JSON does not contain an accessToken.')
        tenant = session.get('tenantURL')
        return token, base_url or (tenant if isinstance(tenant, str) else '')
    return api_key, base_url


def validate_augment_tenant_url(url: str) -> None:
    parsed = urllib.parse.urlsplit(url)
    host = (parsed.hostname or '').lower()
    if parsed.scheme != 'https' or not host.endswith(AUGMENT_HOST_SUFFIX) or parsed.username or parsed.password:
        raise ProviderURLError('Enter your Augment tenant URL, e.g. https://<tenant>.api.augmentcode.com')


def _auggie_executable() -> str | None:
    return settings.AUGGIE_EXECUTABLE or shutil.which('auggie')


def _check_augment(connection) -> 'CheckResult':
    tenant_url = connection.base_url
    try:
        validate_augment_tenant_url(tenant_url)
    except ProviderURLError as exc:
        return CheckResult(False, str(exc))
    try:
        token = connection.get_api_key()
    except ValueError as exc:
        return CheckResult(False, str(exc))
    if not token:
        return CheckResult(False, 'An Augment API token is required.')
    executable = _auggie_executable()
    if not executable:
        return CheckResult(False, 'The Auggie CLI is not installed on the server. Ask an administrator to install it.')

    session = json.dumps({'accessToken': token, 'tenantURL': tenant_url, 'scopes': ['read', 'write']})
    with tempfile.TemporaryDirectory(prefix='aisda-auggie-') as home:
        env = {key: os.environ[key] for key in AUGGIE_ENV_ALLOWLIST if key in os.environ}
        env.update({
            'HOME': home,
            'USERPROFILE': home,
            'APPDATA': os.path.join(home, 'AppData', 'Roaming'),
            'LOCALAPPDATA': os.path.join(home, 'AppData', 'Local'),
            'XDG_CONFIG_HOME': home,
            'AUGMENT_SESSION_AUTH': session,
        })
        try:
            completed = subprocess.run(
                [executable, 'model', 'list', '--json'],
                env=env,
                cwd=home,
                stdin=subprocess.DEVNULL,
                capture_output=True,
                text=True,
                timeout=AUGGIE_TIMEOUT_SECONDS,
            )
        except subprocess.TimeoutExpired:
            return CheckResult(False, 'Augment did not respond in time. Try again.')
        except OSError:
            return CheckResult(False, 'The Auggie CLI could not be started on the server.')

    try:
        payload = json.loads(completed.stdout)
    except ValueError:
        return CheckResult(False, 'Augment returned an unexpected response. Check the token and tenant URL.')
    items = payload.get('models') if isinstance(payload, dict) else None
    if completed.returncode != 0 or not isinstance(payload, dict) or not payload.get('registryAvailable') or not items:
        return CheckResult(False, 'Authentication failed. Check the Augment API token and tenant URL.')

    details = {}
    for item in items[:MAX_MODELS] if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        model_id = _text(item.get('id'), 200)
        if not model_id:
            continue
        efforts = [level for level in item.get('selectableEffortLevels') or [] if isinstance(level, str)]
        short_name = _text(item.get('shortName'), 100)
        parts = [f'Short name: {short_name}' if short_name else '', f'Effort: {", ".join(efforts)}' if efforts else '']
        details[model_id] = {
            'id': model_id,
            'name': _text(item.get('displayName'), 200),
            'description': ' · '.join(filter(None, parts)),
            'context_window': None,
        }
    models = tuple(sorted(details))
    default = _text(payload.get('defaultModelId'), 200)
    suffix = f' (default: {default})' if default else ''
    return CheckResult(True, f'Connected. {len(models)} models available{suffix}.', models, tuple(details[m] for m in models))


def detect_provider(api_key: str) -> str | None:
    if api_key.lstrip().startswith('{') and '"accessToken"' in api_key:
        return AIProvider.AUGMENT
    if api_key.startswith('sk-ant-'):
        return AIProvider.ANTHROPIC
    if api_key.startswith('AIza'):
        return AIProvider.GOOGLE_GEMINI
    if api_key.startswith('sk-'):
        return AIProvider.OPENAI
    return None


def check_connection(connection, allow_private: bool = True) -> CheckResult:
    if connection.provider == AIProvider.AUGMENT:
        return _check_augment(connection)
    spec = PROVIDER_SPECS[connection.provider]
    base_url = effective_base_url(connection.provider, connection.base_url)
    if not base_url:
        return CheckResult(False, 'A base URL is required for this provider.')
    try:
        validate_base_url(base_url, allow_private=allow_private)
    except ProviderURLError as exc:
        return CheckResult(False, str(exc))
    try:
        api_key = connection.get_api_key()
    except ValueError as exc:
        return CheckResult(False, str(exc))
    if spec.api_key_required and not api_key:
        return CheckResult(False, 'An API key is required for this provider.')

    request = _request(connection.provider, base_url, api_key, getattr(connection, 'api_version', ''))
    try:
        with _opener.open(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            body = response.read(MAX_RESPONSE_BYTES + 1)
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            return CheckResult(False, f'Authentication failed (HTTP {exc.code}). Check the API key and its permissions.')
        if exc.code == 404:
            return CheckResult(False, 'Endpoint not found (HTTP 404). Check the base URL.')
        if exc.code == 429:
            return CheckResult(False, 'Rate limited by the provider (HTTP 429). Try again later.')
        if 300 <= exc.code < 400:
            return CheckResult(False, f'The provider redirected the request (HTTP {exc.code}). Use the final URL.')
        return CheckResult(False, f'The provider returned HTTP {exc.code}.')
    except (urllib.error.URLError, TimeoutError, OSError):
        return CheckResult(False, f'Could not reach {urllib.parse.urlsplit(base_url).hostname}. Check the URL and network.')

    if len(body) > MAX_RESPONSE_BYTES:
        return CheckResult(False, 'The provider response was too large.')
    try:
        details = _parse_models(json.loads(body))
    except ValueError:
        return CheckResult(False, 'The provider response was not valid JSON. Check the base URL.')
    models = tuple(model['id'] for model in details)

    model = getattr(connection, 'model', '')
    if not model:
        return CheckResult(True, f'Connected. {len(models)} models available.', models, details)
    if models and model not in models:
        return CheckResult(
            True,
            f'Connected, but model "{model}" was not in the provider\'s list of {len(models)} models.',
            models,
            details,
        )
    return CheckResult(True, f'Connected. Model "{model}" is available.', models, details)
