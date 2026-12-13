# AISDA Frontend

The AISDA frontend is a Next.js 16 App Router application using React 19 and TypeScript. It provides sign-in, role-based portals, profile management, AI assistants, AI administration, and the PDF Scanner.

For repository-wide setup, environment variables, security, testing, and API documentation, see the [root README](../README.md).

## Requirements

- Node.js 20 or newer.
- npm.
- The Django backend running at `http://127.0.0.1:8000` by default.

## Start locally

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

Set `AISDA_BACKEND_URL` if the Django API is hosted elsewhere:

```powershell
$env:AISDA_BACKEND_URL="http://127.0.0.1:8000"
npm run dev
```

## Available commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production build |
| `npm run lint` | Run ESLint |

## Portal routes

| Route | Purpose |
| --- | --- |
| `/login` | Authentication |
| `/admin` | Admin dashboard |
| `/admin/profile` | Profile settings |
| `/admin/ai` | AI assistant |
| `/admin/ai-configuration` | Provider and model administration |
| `/admin/pdf-scanner` | PDF Scanner |
| `/workspace` | Standard User dashboard |
| `/workspace/profile` | Profile settings |
| `/workspace/ai` | AI assistant |
| `/workspace/pdf-scanner` | PDF Scanner |
| `/view` | Viewer dashboard |
| `/view/profile` | Profile settings |
| `/view/ai` | AI assistant |
| `/view/pdf-scanner` | PDF Scanner |

The root `/` route redirects to `/login`.

## Project structure

```text
app/
  login/                       Sign-in page
  admin/                       Admin portal pages
  workspace/                   Standard User portal pages
  view/                        Viewer portal pages
components/
  ai/                          AI assistant and configuration
  pdf/                         PDF Scanner and documentation
  profile/                     Profile settings
  shell/                       Portal navigation and dashboards
lib/
  api/                         CSRF and API fetch helpers
  auth/                        Authentication and profile helpers
types/                         Shared API and authentication types
public/                        Static assets and PDF.js worker
```

## API integration

Frontend API calls use same-origin `/api/v1/*` paths. Next.js rewrites these requests to `AISDA_BACKEND_URL`. Mutating requests receive the Django CSRF cookie token through the `X-CSRFToken` header.

The API helper is in [lib/api/client.ts](lib/api/client.ts). Session and profile helpers are in [lib/auth/session.ts](lib/auth/session.ts).

## Authentication and routing

After login, Django returns a portal value:

- `admin` for Admin users.
- `workspace` for Standard Users.
- `view` for Viewer users.

The frontend redirects the user to `/{portal}`. `PortalShell` checks the current session and passes portal-specific information to its page.

## PDF Scanner

The PDF Scanner is implemented as a client-side React component and uses browser APIs and in-browser libraries for camera capture, PDF rendering, OCR, DOCX conversion, annotations, and ZIP creation.

See [components/pdf/PDFScanner.md](components/pdf/PDFScanner.md) for the complete user and developer guide.

## Production build

```powershell
npm run lint
npm run build
npm run start
```

Configure `AISDA_BACKEND_URL` for the deployed API and keep the frontend and backend behind trusted HTTPS origins.
