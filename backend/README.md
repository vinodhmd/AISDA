# AISDA Backend

The AISDA backend is a Django 6 REST API with Django REST Framework and drf-spectacular. It provides session authentication, role permissions, user profiles, encrypted AI provider connections, model catalog management, usage summaries, and phase topics.

For repository-wide setup and frontend information, see the [root README](../README.md).

## Requirements

- Python 3.12 or newer is recommended.
- A Python virtual environment.
- SQLite for local development or another database through `DATABASE_URL`.

## Local setup

```powershell
cd backend
py -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo_users
python manage.py runserver 127.0.0.1:8000
```

The API is available at `http://127.0.0.1:8000/api/v1/`.

## Development users

The `seed_demo_users` command is development-only and resets each demo user's password:

| Username | Password | Access level |
| --- | --- | --- |
| `admin` | `Admin@AISDA2026` | Admin |
| `standard` | `Standard@AISDA2026` | Standard User |
| `viewer` | `Viewer@AISDA2026` | Viewer |

Environment overrides:

- `AISDA_DEMO_ADMIN_PASSWORD`
- `AISDA_DEMO_STANDARD_PASSWORD`
- `AISDA_DEMO_VIEWER_PASSWORD`

## Project structure

```text
apps/
  identity/
    models.py                    Custom user and access-level models
    serializers.py               Authentication/profile serializers
    views.py                     Auth, profile, password and photo APIs
    urls.py                      Identity routes
    tests.py                     Authentication/profile tests
    management/commands/         Demo-user seed command
  ai/
    models.py                    AI provider, model and usage models
    providers.py                 Provider detection and connection testing
    serializers.py               AI API serialization and validation
    views.py                     AI configuration and status endpoints
    urls.py                      AI routes
    crypto.py                    Fernet API-key encryption
    tests.py                     AI API tests
config/
  settings.py                    Django configuration
  urls.py                        Top-level routes
db.sqlite3                       Local SQLite database
```

## Main API routes

| Route | Purpose |
| --- | --- |
| `GET /api/v1/auth/csrf/` | Set the CSRF cookie |
| `POST /api/v1/auth/login/` | Start a session |
| `POST /api/v1/auth/logout/` | End a session |
| `GET /api/v1/me/` | Current user, portal and permissions |
| `GET/PATCH /api/v1/me/profile/` | Read or update the profile |
| `POST /api/v1/me/password/` | Change password |
| `GET/PUT/DELETE /api/v1/me/photo/` | Manage JPEG profile photo |
| `GET /api/v1/ai/providers/` | List provider choices |
| `GET /api/v1/ai/status/` | Default AI connection status |
| `GET/POST /api/v1/ai/connections/` | List/create platform connections |
| `GET/PATCH/DELETE /api/v1/ai/connections/{id}/` | Manage a platform connection |
| `POST /api/v1/ai/connections/{id}/test/` | Test a platform connection |
| `GET/PATCH /api/v1/ai/models/` | Search/list or update model catalog entries |
| `GET/PUT/DELETE /api/v1/me/ai-connection/` | Manage the current user's AI connection |
| `GET /api/v1/me/ai-usage/` | Usage summary |
| `GET/POST/PATCH/DELETE /api/v1/me/phase-topics/` | Manage saved AI topics |
| `GET /api/v1/schema/` | OpenAPI JSON |
| `GET /api/v1/docs/` | Swagger UI |

## Authentication

- Login and logout require CSRF protection.
- APIs use Django session authentication.
- Most endpoints require an authenticated user.
- AI provider/model administration requires the Admin bundle.
- Login responses include `portal` and server-derived `permissions`.
- Profile update endpoints ignore privileged fields supplied by the client.

## Data models

### Identity

`User` extends Django's `AbstractUser` and adds:

- Access level.
- Phone number.
- Address.
- JPEG profile photo.
- Portal routing.
- Role bundle permissions.

### AI

- `AIModel`: searchable model catalog entry and effective enable/disable state.
- `AIProviderConnection`: platform-wide provider connection with encrypted API key.
- `UserAIConnection`: per-user provider connection with encrypted API key.
- `AIUsageRecord`: model, token usage and timestamp.
- `PhaseTopic`: per-user topic saved under domain, methodology and phase.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///backend/db.sqlite3` | Database connection URL |
| `DJANGO_SECRET_KEY` | Development-only placeholder | Django signing secret |
| `DJANGO_DEBUG` | `1` | Debug mode |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Allowed hostnames |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `http://localhost:3000` | Trusted CSRF origins |
| `DJANGO_MEDIA_ROOT` | `backend/media` | Profile-photo storage |
| `AISDA_ENCRYPTION_KEY` | Empty | Fernet key for provider API keys |
| `AISDA_AI_ALLOW_INSECURE_HTTP` | `0` | Permit HTTP provider endpoints |
| `AISDA_AI_MODEL_DEFAULT_ACCESS` | `enabled` | Default model catalog access |
| `AISDA_AUGGIE_PATH` | Empty | Optional Augment/Auggie executable |

Generate `AISDA_ENCRYPTION_KEY`:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

## AI provider support

- OpenAI
- Anthropic
- Azure OpenAI
- Google Gemini
- OpenAI-compatible endpoints such as Ollama, LM Studio, vLLM, and OpenRouter
- Augment/Auggie

AI connection validation blocks unsafe private-network targets and requires HTTPS except for explicitly allowed local-host HTTP connections or when insecure HTTP is enabled by an administrator.

## Tests

```powershell
cd backend
python manage.py test
```

The test suite covers authentication, CSRF, password and profile behavior, photo validation, role authorization, AI connection encryption, provider detection, network protection, model catalog behavior, and usage.
