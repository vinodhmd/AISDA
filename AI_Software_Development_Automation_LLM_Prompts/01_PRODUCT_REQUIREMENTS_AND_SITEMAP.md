# Product Requirements and Sitemap

## 1. Product purpose
A central web application for managing software requirements, change requests, development, AI-assisted test automation, CI/CD results, and defects with JIRA and GitHub/GitLab integrations.

## 2. Admin portal pages
| Page | Purpose |
|---|---|
| Admin Dashboard | Platform health, active projects, integration health, pipeline/test summaries |
| Organizations/Workspaces | Create and configure organizations/workspaces |
| Users | Invite, activate, deactivate, and manage users |
| Roles & Permissions | Configure Admin, Standard User, Viewer and granular permissions |
| Projects | Create projects, teams, lifecycle settings and ownership |
| Integrations | Configure JIRA, GitHub and GitLab connections |
| Repository Mapping | Map projects to repositories, branches and automation repositories |
| AI Configuration | Approved providers/models, task routing, budgets, retention and policy settings |
| Environments | Register environment metadata and secret references |
| Runner Configuration | Configure approved isolated automation runners |
| Audit Logs | Search privileged actions, integration events and AI activity |
| System Settings | Platform-wide settings, retention, notifications and feature flags |

## 3. Standard User portal pages
| Page | Purpose |
|---|---|
| My Dashboard | Assigned work, recent activity, test status and notifications |
| Projects | Projects accessible to the user |
| Requirements | Create/refine requirements and acceptance criteria |
| Change Requests | Intake, impact analysis, approval status and traceability |
| Development Tasks | Break requirements into tasks and track status |
| Code Workspace | View linked branches, commits, pull requests/merge requests; propose changes |
| AI Assistant | Requirement analysis, code suggestions, review assistance and test generation |
| Test Strategy | Define scope, risk, test levels and coverage |
| Test Scenarios/Cases | Create, review, link and maintain scenarios/cases |
| Automation Scripts | Generate, edit, review and link scripts to test cases |
| Test Runs | Trigger authorized non-production runs and inspect results |
| Defects | Create/link JIRA defects and track resolution |
| Reports | Project-level delivery, coverage, execution and defect reports |
| Profile/Notifications | Personal settings and alerts |

## 4. Viewer portal pages
- Viewer Dashboard.
- Project overview and milestone status.
- Requirements and change request details (read-only).
- Development progress and linked code review status (read-only).
- Test cases and automation coverage (read-only).
- CI/CD and test execution results (read-only).
- Defect summaries and traceability (read-only).
- Reports and permitted evidence downloads.
- Notifications and profile.

Viewer access must not expose secret values, private tokens, restricted source files, personal data, or projects outside the viewer's scope.

## 5. Shared UX
- Project/workspace selector with clear active context.
- Search across permitted requirements, issues, tests, runs and defects.
- Filters, pagination, sorting and saved views.
- Traceability links across lifecycle entities.
- Status history and activity timeline.
- Loading, empty, error, forbidden and disconnected-integration states.
- Responsive design and accessible keyboard navigation.

## 6. Decisions to confirm
- JIRA Cloud or Data Center?
- GitHub, GitLab, or both? Cloud or self-managed?
- One organization or multi-tenant SaaS?
- Which LLM providers/models are approved?
- Should AI only suggest code/scripts, or may it create branches and pull requests after approval?
- Which automation frameworks are required beyond Playwright TypeScript?
- Which CI/CD systems must be supported?
- What data can be sent to external LLM providers?
- What are the retention and compliance requirements?
