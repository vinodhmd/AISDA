# Backend, Data Model and API Prompt

## Technology
Django, Django REST Framework, PostgreSQL, background task queue and OpenAPI.

## Candidate bounded modules
- identity: users, sessions, role bundles, granular permissions.
- workspaces: organizations, workspaces, project membership.
- projects: projects, environments, teams.
- integrations: JIRA/GitHub/GitLab connections, scopes, sync jobs, webhook events.
- requirements: requirements, change requests, acceptance criteria, impact records.
- development: tasks, code links, review records.
- testing: strategies, scenarios, cases, coverage links.
- automation: frameworks, repositories, scripts, script versions, review status.
- execution: pipeline runs, jobs, test results, artifacts.
- defects: defects and external JIRA issue links.
- ai: model configurations, task runs, prompt versions, provenance, approval records.
- audit: security and business audit events.
- notifications: in-app notifications.

Confirm relationships and lifecycle before implementing the complete schema.

## Candidate entities
User, Role, Permission, Workspace, Project, ProjectMembership, Environment, IntegrationConnection, ExternalResourceMapping, WebhookEvent, Requirement, ChangeRequest, AcceptanceCriterion, DevelopmentTask, Repository, BranchReference, CommitReference, PullRequestReference, TestStrategy, TestScenario, TestCase, AutomationFramework, AutomationScript, ScriptReview, PipelineRun, TestResult, ArtifactReference, Defect, AIJob, AIApproval, AuditEvent, Notification.

## API conventions
- Version APIs under `/api/v1/`.
- Use consistent error schema, pagination, filtering, sorting and request IDs.
- Use serializers for validation and service layers for multi-step workflows.
- Enforce authorization in querysets and service methods.
- Publish OpenAPI.
- Use asynchronous jobs for external synchronization and long-running AI/automation operations.
- Add idempotency for actions that may be retried.

## Candidate endpoints
- `/api/v1/me/`, `/api/v1/me/permissions/`
- `/api/v1/admin/users/`, `/api/v1/admin/roles/`
- `/api/v1/projects/`, `/api/v1/projects/{id}/members/`
- `/api/v1/integrations/`, `/api/v1/integrations/{id}/sync/`
- `/api/v1/webhooks/jira/`, `/api/v1/webhooks/github/`, `/api/v1/webhooks/gitlab/`
- `/api/v1/requirements/`, `/api/v1/change-requests/`
- `/api/v1/development-tasks/`
- `/api/v1/test-cases/`, `/api/v1/automation-scripts/`
- `/api/v1/ai/jobs/`, `/api/v1/ai/jobs/{id}/approve/`
- `/api/v1/pipeline-runs/`, `/api/v1/test-results/`
- `/api/v1/defects/`, `/api/v1/reports/`

Finalize endpoints from approved user journeys. Do not expose arbitrary proxy endpoints to external systems.

## Security and reliability
- Encrypt integration credentials at rest or use a secret manager.
- Never return credentials in API responses.
- Validate webhook authenticity and deduplicate events.
- Enforce tenant/project/repository/environment access.
- Protect against IDOR, mass assignment, SSRF, injection and privilege escalation.
- Add audit trails for role changes, integration changes, approvals, code actions and pipeline triggers.
- Set timeouts and rate limits for external provider calls.
- Test provider outage, token revocation, duplicate webhook and retry behavior.
