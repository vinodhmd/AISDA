# Automation Framework and Execution Prompt

## Goal
Manage automation test assets and execute approved scripts through isolated runners.

## Initial framework
- Playwright + TypeScript as the first supported framework.
- Keep framework adapters extensible for Java, Selenium, API test frameworks or other approved stacks.
- Store scripts in a connected automation repository with version history and test case traceability.
- Enforce project-specific coding standards, page-object or fixture conventions, reusable utilities, selectors, logging and reporting patterns.

## Script lifecycle
Draft generated → developer edits → static checks → peer review → approved → committed through authorized workflow → CI execution → result published → maintenance.

## AI generation input
- Requirement and acceptance criteria.
- Approved test scenarios/cases.
- Existing framework conventions and selected repository context.
- Environment variable names and data schema, never secret values.
- Required browser/API/database setup details.
- Existing reusable fixtures, page objects and helper APIs.

## Runner security
- Execute untrusted or generated code only in ephemeral isolated containers/VMs.
- Use non-root execution, CPU/memory/time limits, workspace isolation and restricted network egress.
- Use short-lived scoped credentials only when required.
- Never mount production secrets or unrestricted host paths.
- Separate test environments from production.
- Record runner image/version, commit SHA, command, environment label, start/end, exit code and artifacts.
- Sanitize logs and artifacts for secrets and personal data.

## Execution controls
- Viewer: read results only.
- Standard User: trigger only permitted projects/environments and approved scripts.
- Admin: configure runners and policies; production access still requires explicit approval and safeguards.
- Support cancellation, timeout, retry policy, concurrency limits and queue status.
- Do not retry non-idempotent actions blindly.

## Result model
Capture passed/failed/skipped counts, duration, test-level status, error summary, trace/screenshot/video references, environment, script version, commit, pipeline URL and linked requirement/defect.

## Acceptance
- Generated script is clearly marked draft.
- Script cannot run in a protected environment before approval.
- Viewer cannot trigger or modify a run.
- Runner cannot access other projects' files or secrets.
- Results are linked back to requirement, test case, script version and commit.
