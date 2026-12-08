# Test Strategy and Acceptance Criteria

## Test layers
- Unit: permission rules, mapping logic, lifecycle transitions, AI policy gates.
- API: validation, authorization, pagination, integration errors, webhook handling.
- Integration: JIRA/GitHub/GitLab adapters using mocks/sandbox accounts.
- UI: portal navigation, read-only behavior, forms, traceability panels.
- E2E: role-based workflows using Playwright.
- Security: IDOR, privilege escalation, webhook spoofing/replay, prompt injection, secret leakage, runner isolation.
- Performance: dashboard, search, synchronization queue and concurrent test execution.

## Admin scenarios
- Admin invites user and assigns a role.
- Admin creates project and grants project membership.
- Admin configures JIRA and a Git provider using least privilege.
- Admin maps project to repository.
- Admin sees integration health and sync failures.
- Admin configures approved AI model policy and runner policy.
- Admin reviews audit events.
- Admin cannot view raw token values after saving.

## Standard User scenarios
- User views only assigned projects.
- User creates/refines requirement and acceptance criteria.
- User links requirement to JIRA issue.
- User reviews linked branch/PR/MR metadata.
- User generates draft test scenarios and automation scripts.
- User submits script for peer review.
- Authorized user triggers an approved non-production run.
- User reviews results and drafts/links a defect.
- User cannot change global integration or user-role settings.

## Viewer scenarios
- Viewer can read authorized project dashboard and lifecycle traceability.
- Viewer can view permitted requirements, code review status, test coverage and execution results.
- Viewer cannot create, edit, delete, approve, merge, trigger, export restricted data, or manage integrations.
- Viewer cannot access another project by changing an identifier in the URL/API.

## Traceability acceptance
For a sample requirement, demonstrate links to:
Requirement/CR → JIRA issue → development task → repository PR/MR/commit → test case → automation script version → pipeline run → test result → defect.

## Definition of Done
- Approved requirements and role matrix.
- OpenAPI and data model updated.
- Unit/API/E2E tests pass.
- Security checks pass.
- No secrets in client bundles/logs.
- Admin, Standard User and Viewer flows verified.
- Documentation, setup, known gaps and deployment guide updated.
