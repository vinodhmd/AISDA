# Integration Prompt — JIRA, GitHub and GitLab

## Goal
Implement secure, resilient integrations that preserve traceability between requirements, code changes, automation tests, pipeline runs and defects.

## JIRA integration
Support configurable JIRA Cloud/Data Center strategy after confirming target edition.
- OAuth 2.0 or approved app/token method.
- Select allowed JIRA sites, projects and issue types.
- Read issue key, summary, description, status, priority, assignee, labels, comments/links only as permitted.
- Create/update/link issues only when explicitly authorized.
- Map platform requirements/CRs and defects to JIRA issue keys.
- Use webhooks for issue changes where available; verify signatures/secrets and deduplicate deliveries.
- Provide scheduled reconciliation to recover missed webhook events.
- Handle pagination, rate limits, retries, API version differences and deleted/permission-restricted issues.
- Keep field mappings configurable; do not assume custom fields are identical across JIRA projects.

## GitHub integration
- Prefer GitHub App installation with least-privilege repository permissions.
- Support selected repositories only.
- Read branches, commits, pull requests, reviews, checks and workflow run status according to granted scopes.
- Branch/commit/PR creation must be an explicit capability with user approval and audit.
- Do not merge or deploy automatically by default.
- Validate webhook signatures and deduplicate event IDs.

## GitLab integration
- Support GitLab.com and self-managed only after compatibility requirements are confirmed.
- Use OAuth or scoped project/group access tokens with least privilege.
- Read projects, branches, commits, merge requests, pipelines, jobs and artifacts as permitted.
- Trigger pipelines or create branches/MRs only with explicit permission and policy approval.
- Validate webhook tokens/signatures where supported and deduplicate event deliveries.

## Common integration architecture
- Integration service/adapters isolate provider-specific APIs.
- Store credentials encrypted server-side or in a secrets manager.
- Never send raw integration tokens to the browser or LLM.
- Store external IDs and stable mappings.
- Use background jobs for synchronization; do not block UI requests on long API calls.
- Use idempotency keys and retry with exponential backoff for transient failures.
- Respect provider rate limits and expose sync status/errors to Admin.
- Provide disconnect, token rotation, scope review and revocation guidance.
- Record who connected an account, when, which scopes were granted, and last successful sync.

## Traceability model
Requirement/CR → JIRA issue → development task → repository/branch/commit/PR or MR → test case → automation script → pipeline/test run → defect/JIRA issue.

## Acceptance tests
- Unauthorized user cannot connect or disconnect integrations.
- A project cannot read a repository that has not been mapped and authorized.
- Webhook with invalid signature is rejected.
- Duplicate webhook delivery does not duplicate records or actions.
- Rate-limit response is retried safely.
- Revoked token changes integration health to disconnected/reauthorization required.
- Viewer can inspect permitted sync metadata but cannot mutate external systems.
