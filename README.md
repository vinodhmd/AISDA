# AISDA - AI Software Development & Test Automation Platform

AISDA is a full-stack web platform for coordinating software delivery and AI-assisted test automation. The repository contains a Django REST API and a Next.js App Router frontend with separate experiences for Admin, Standard User, and Viewer roles.

## Repository overview

```text
AISDA-FDE/
|-- backend/                     Django REST API
|   |-- apps/identity/           Authentication, users, roles and profiles
|   |-- apps/ai/                AI providers, models, connections and usage
|   |-- config/                 Django settings and top-level URLs
|   `-- db.sqlite3              Local SQLite database
|-- frontend/                    Next.js + React + TypeScript application
|   |-- app/                     Login and role-based portal routes
|   |-- components/              Shared portal, AI and PDF components
|   |-- lib/                     API and session helpers
|   `-- public/                  Static assets and PDF.js worker
`-- AI_Software_Development_Automation_LLM_Prompts/
                                Product and implementation specification prompts
```

## Implemented features

- Session-based authentication with CSRF protection.
- Three access levels: Admin, Standard User, and Viewer.
- Server-defined role permission bundles; clients cannot elevate their own access level.
- Admin, workspace, and read-only viewer dashboards.
- User profile, name, email, phone, address, password, and JPEG profile-photo management.
- AI provider configuration and model catalog management for administrators.
- Per-user AI connection configuration and model discovery.
- Encrypted server-side API-key storage and masked API-key responses.
- Provider support for OpenAI, Anthropic, Azure OpenAI, Google Gemini, OpenAI-compatible endpoints, and Augment/Auggie.
- Connection testing, provider status, usage summaries, and saved AI phase topics.
- Browser-based PDF scanning, PDF preview, image/DOCX conversion, OCR, annotation, and source-file ZIP export.
- OpenAPI schema and Swagger documentation.

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript |
| Backend | Django 6, Django REST Framework |
| Database | SQLite for local development; configurable through `DATABASE_URL` |
| API documentation | drf-spectacular / OpenAPI |
| Authentication | Django sessions, CSRF cookies, server-side permissions |
| PDF tools | PDF.js, jsPDF, pdf-lib, Tesseract.js, Mammoth, html2canvas |
| Packaging | npm and pip |

## Prerequisites

- Python 3.12 or newer is recommended for Django 6.
- Node.js 20 or newer is recommended for the Next.js version used by this repository.
- npm.
- A terminal with the repository root as the working directory.

## Local setup

### 1. Create and activate a Python environment

```powershell
cd backend
py -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 2. Configure the backend

Initialize the database:

```powershell
python manage.py migrate
python manage.py seed_demo_users
python manage.py runserver 127.0.0.1:8000
```

The demo-user command is allowed only when `DJANGO_DEBUG=1`. It creates or resets these development users:

| Username | Default password | Portal |
| --- | --- | --- |
| `admin` | `Admin@AISDA2026` | `/admin` |
| `standard` | `Standard@AISDA2026` | `/workspace` |
| `viewer` | `Viewer@AISDA2026` | `/view` |

Override demo passwords with `AISDA_DEMO_ADMIN_PASSWORD`, `AISDA_DEMO_STANDARD_PASSWORD`, and `AISDA_DEMO_VIEWER_PASSWORD`.

Do not use demo credentials or the development secret key in production.

### 3. Install and start the frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. API requests under `/api/v1` are proxied to `http://127.0.0.1:8000` by default.

Set `AISDA_BACKEND_URL` before starting Next.js to use another backend URL.

## Environment variables

### Django

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite at `backend/db.sqlite3` | Django database connection |
| `DJANGO_SECRET_KEY` | Development-only placeholder | Django signing secret |
| `DJANGO_DEBUG` | `1` | Enables development behavior |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Comma-separated allowed hosts |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `http://localhost:3000` | Comma-separated CSRF origins |
| `DJANGO_MEDIA_ROOT` | `backend/media` | Uploaded profile-photo directory |
| `AISDA_ENCRYPTION_KEY` | Empty | Required Fernet key for encrypting AI API keys |
| `AISDA_AI_ALLOW_INSECURE_HTTP` | `0` | Allows configured HTTP provider endpoints only when explicitly enabled |
| `AISDA_AI_MODEL_DEFAULT_ACCESS` | `enabled` | Default AI model catalog access: `enabled` or `disabled` |
| `AISDA_AUGGIE_PATH` | Empty | Optional Augment/Auggie executable path |

Generate a production-compatible Fernet key in Python:

```python
from cryptography.fernet import Fernet
print(Fernet.generate_key().decode())
```

Set the generated value as `AISDA_ENCRYPTION_KEY`.

### Next.js

| Variable | Default | Purpose |
| --- | --- | --- |
| `AISDA_BACKEND_URL` | `http://127.0.0.1:8000` | Django origin used by Next.js API rewrites |

## Application routes

### Frontend

| Route | Available to |
| --- | --- |
| `/login` | Sign-in page |
| `/admin` | Admin dashboard |
| `/admin/profile` | Admin profile settings |
| `/admin/ai` | Admin AI assistant |
| `/admin/ai-configuration` | AI provider and model configuration |
| `/admin/pdf-scanner` | PDF Scanner |
| `/workspace` | Standard User dashboard |
| `/workspace/profile` | Standard User profile |
| `/workspace/ai` | AI assistant |
| `/workspace/pdf-scanner` | PDF Scanner |
| `/view` | Viewer dashboard |
| `/view/profile` | Viewer profile |
| `/view/ai` | AI assistant |
| `/view/pdf-scanner` | PDF Scanner |

### Backend

| Endpoint group | Purpose |
| --- | --- |
| `/api/v1/auth/*` | CSRF, login and logout |
| `/api/v1/me/*` | Current user, profile, password and JPEG photo |
| `/api/v1/ai/providers/` | Available AI providers |
| `/api/v1/ai/status/` | Effective platform AI status |
| `/api/v1/ai/connections/*` | Administrator provider connections |
| `/api/v1/ai/models/*` | AI model catalog |
| `/api/v1/me/ai-connection/` | Per-user AI connection |
| `/api/v1/me/ai-usage/` | AI usage summary |
| `/api/v1/me/phase-topics/*` | User saved phase topics |
| `/api/v1/schema/` | OpenAPI JSON |
| `/api/v1/docs/` | Swagger UI |
| `/django-admin/` | Django administration |

## Role permissions

| Access level | Permission bundle |
| --- | --- |
| Admin | User and role management, integration configuration, AI configuration, audit, project creation and reading, result reading, report export |
| Standard User | Project reading, requirement/test case/script/defect writing, AI generation, pipeline triggering, result reading, report export |
| Viewer | Project reading, result reading, report export |

Server-side permissions are the source of truth. Frontend route visibility does not replace Django authorization.

## Security notes

- API keys are encrypted at rest with Fernet when an encryption key is configured.
- API-key values are never returned by the API; responses expose only masked last four characters and connection status.
- Private, loopback, link-local, multicast, and metadata-network targets are blocked for user-defined HTTP endpoints unless explicitly safe for local development.
- Authentication uses secure session and CSRF behavior.
- Profile photos are limited to JPEG and 2 MB.
- External provider content must be treated as untrusted.
- AI-generated output should remain a draft until reviewed and approved by an authorized human.
- Secrets should be supplied through environment variables or a secret manager, never committed to source code.

## Testing

Run Django tests:

```powershell
cd backend
python manage.py test
```

Run frontend static checks:

```powershell
cd frontend
npm run lint
npm run build
```

## PDF Scanner

The complete PDF Scanner feature and user guide is consolidated in [frontend/components/pdf/PDFScanner.md](frontend/components/pdf/PDFScanner.md).

## Product specifications

The `AI_Software_Development_Automation_LLM_Prompts` folder contains the detailed product requirements and implementation specifications:

- Master platform and lifecycle prompts.
- Product requirements and sitemap.
- Access control and permissions.
- JIRA, GitHub, and GitLab integration requirements.
- AI lifecycle and guardrails.
- Frontend, backend, automation, security, testing, CI/CD, and coding-agent instructions.

## Production readiness

This repository is a development implementation and contains local/demo defaults. Before production deployment:

1. Set a strong `DJANGO_SECRET_KEY`.
2. Set `AISDA_ENCRYPTION_KEY` and protect its lifecycle.
3. Set `DJANGO_DEBUG=0` and explicit allowed hosts and CSRF origins.
4. Replace SQLite with a supported managed database.
5. Set HTTPS-only cookies and a trusted reverse-proxy configuration.
6. Configure a persistent media store or object storage.
7. Add integration credentials to a secret manager.
8. Review network restrictions, CSP, CORS, rate limits, audit logging, backups, and monitoring.
