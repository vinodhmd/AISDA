# CI/CD, Deployment and Operations

## Pipeline stages
1. Format, lint, type check.
2. Unit and API tests.
3. Build frontend/backend artifacts.
4. Dependency, secret and container scans.
5. Publish immutable versioned artifacts.
6. Deploy to development/test.
7. Smoke and E2E tests.
8. Approval gate for staging/production.
9. Deploy, health checks and rollback readiness.

## Application environments
- Local development.
- Shared development.
- QA/test.
- Staging.
- Production.

Keep environment configuration and secrets separate. Production credentials must not be available to ordinary test runners.

## Integration operations
- Monitor webhook delivery, sync queue depth, provider API errors and rate limits.
- Provide retry and reconciliation tools to Admin.
- Show last successful sync and connection health.
- Alert on revoked credentials, repeated failures and abnormal webhook volume.
- Make synchronization idempotent.

## AI operations
- Track model/provider usage, latency, failure rate and cost by project/task.
- Enforce budgets and rate limits.
- Version prompts and model routing policies.
- Provide fallback behavior when an AI provider is unavailable.
- Do not silently switch to an unapproved provider.

## Automation operations
- Monitor runner queue, duration, failures, resource consumption and artifact storage.
- Patch runner images and dependencies.
- Restrict runner network access.
- Retain logs and artifacts according to policy.
- Test cancellation, timeout, cleanup and isolation.

## Deliverables
- CI configuration.
- Docker/local development setup where appropriate.
- `.env.example` with names only, no secrets.
- Deployment and migration runbook.
- Backup/restore and rollback instructions.
- Monitoring dashboards and alert definitions.
- Integration troubleshooting guide.
- Admin and user operating guide.

Never deploy, merge protected branches, or alter production infrastructure without explicit authorization.
