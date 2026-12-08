# Coding Agent Task Sequence

Use this document with the master prompt. Execute one phase at a time and report results before proceeding.

## Phase 1 — Discovery
- Inspect repository, branch, framework and dependencies.
- Identify existing application structure and conventions.
- Confirm product scope and integration targets.
- Produce gaps, assumptions, risks and phased plan.
- Do not modify files yet.

## Phase 2 — Product design
- Produce Admin, Standard User and Viewer sitemap.
- Finalize role/permission matrix and project scope.
- Define core user journeys and status transitions.
- Draft wireframes and shared design system.
- Obtain approval.

## Phase 3 — Architecture
- Define bounded modules and data relationships.
- Design integration adapter architecture.
- Define AI gateway, approval gates and runner isolation.
- Produce threat model and API contract.
- Obtain approval before migrations/scaffolding.

## Phase 4 — Foundation
- Authentication, user profile, workspace/project membership.
- Role and granular permission enforcement.
- Audit framework and API conventions.
- Basic Admin, Standard User and Viewer shells.

## Phase 5 — Integrations
- JIRA adapter and webhook ingestion.
- GitHub or GitLab adapter and webhook ingestion.
- Repository/project mapping and sync status.
- Sandbox tests, retries, deduplication and revocation behavior.

## Phase 6 — Requirements and development traceability
- Requirement/CR workspace.
- Acceptance criteria and impact analysis.
- JIRA issue linking.
- Development task and repository reference linking.

## Phase 7 — AI assistance
- Provider/model configuration.
- Requirement refinement and task suggestions.
- Code review assistance and patch proposal workflow.
- Human approval and provenance.

## Phase 8 — QA and automation
- Test strategy, scenarios and test cases.
- Playwright TypeScript script generation.
- Script review/versioning and repository integration.
- Isolated runner and CI execution.
- Result/artifact ingestion and defect linking.

## Phase 9 — Reporting
- Role-scoped dashboards.
- Traceability and automation coverage reports.
- Pipeline/test trends and defect analytics.
- Viewer read-only experience.

## Phase 10 — Hardening and release
- Security and privacy tests.
- Accessibility and performance tests.
- CI/CD and deployment runbooks.
- Backup, restore, rollback and handover.

## Required report after every phase
- Completed work and decisions.
- Files created/modified.
- API/schema changes.
- Tests run and results.
- Security implications.
- Remaining gaps and next phase.
- Ask before proceeding if the next step requires a major or irreversible decision.
