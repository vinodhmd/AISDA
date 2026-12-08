# Frontend Implementation — Three Role-Based Portals

## Technology
Next.js App Router, React, TypeScript, accessible component library and typed API client. Follow existing repository conventions.

## Suggested structure
```text
frontend/
  app/
    (auth)/login/
    (admin)/admin/
    (standard)/workspace/
    (viewer)/view/
  components/
    shell/
    navigation/
    tables/
    forms/
    traceability/
    status/
  features/
    users/
    projects/
    requirements/
    integrations/
    ai-assistant/
    code-review/
    test-cases/
    automation/
    pipeline-runs/
    defects/
    reports/
  lib/
    api/
    auth/
    permissions/
    validation/
  types/
```

## Portal behavior
- Admin shell: platform administration navigation.
- Standard User shell: project delivery workspace navigation.
- Viewer shell: read-only project insights navigation.
- Determine role and project scope from trusted backend responses.
- Never rely on hidden buttons or client route guards for security.
- Viewer pages must not render edit, delete, approve, trigger, merge or integration configuration controls.
- Show clear read-only labels and explain when an action is unavailable.
- Handle session expiry, forbidden response, integration disconnected, sync pending and provider rate-limit states.

## Important screens
- Project overview with lifecycle status and traceability.
- Requirement/CR detail with acceptance criteria and linked JIRA item.
- Repository activity panel with branch, commit, PR/MR and checks.
- AI assistant panel with source references and approval actions.
- Test case list/detail and automation script editor/review.
- Pipeline run list/detail with logs, artifacts and test summary.
- Defect list/detail linked to JIRA.
- Admin integration setup and health status.

## Quality requirements
- Server-side pagination/filtering for large lists.
- No secret values in client-side state, HTML, browser storage or logs.
- Accessible keyboard and screen-reader behavior.
- Loading, empty, error, success and forbidden states.
- Playwright E2E coverage for each portal and cross-role denial.
- No fake working controls or placeholder success messages.
