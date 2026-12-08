# Access Control Matrix — Admin, Standard User, Viewer

The three named access levels are product-facing role bundles. Implement granular permissions and project-level scope beneath them.

| Capability | Admin | Standard User | Viewer |
|---|---:|---:|---:|
| View platform dashboard | Yes | Project scope | Project scope |
| Manage users and role assignments | Yes | No | No |
| Create/configure projects | Yes | Only if granted | No |
| Configure JIRA/Git integrations | Yes | No | No |
| View linked JIRA issues | Authorized scope | Authorized scope | Authorized scope |
| Create/update requirements and CRs | Yes | If granted | No |
| Approve requirements/CRs | If granted | If granted | No |
| View linked repository metadata | Yes | Authorized scope | Authorized scope |
| Create branches/commits/PRs | Policy-controlled | If granted | No |
| Merge code | Explicit permission only | Explicit permission only | No |
| Generate code with AI | If enabled | If enabled | No |
| Approve AI-generated code | If granted | If granted | No |
| Create/edit test cases | Yes | If granted | No |
| Generate automation scripts | If enabled | If enabled | No |
| Approve automation scripts | If granted | If granted | No |
| Trigger test pipeline | If granted | If granted | No |
| View test results | Yes | Authorized scope | Authorized scope |
| Create/link defects | If granted | If granted | No |
| Export reports | If granted | If granted | If granted |
| View audit logs | Admin scope | No | No |

## Required authorization model
- Deny by default.
- Check user identity, active status, role, project membership, resource scope and action permission on the server.
- Enforce repository and environment boundaries, not only project UI visibility.
- Viewer is strictly read-only: reject POST, PUT, PATCH, DELETE, merge, approve, trigger, and credential-management actions.
- Standard User must not receive Admin privileges by implication.
- Support temporary permissions only if explicitly designed, with expiry and audit.
- Prevent privilege escalation through client-supplied role IDs, project IDs, repository IDs, or owner IDs.
- Add tests for every allowed/denied role-action pair and cross-project access attempts.

## Audit events
Record actor, timestamp, action, target, project/workspace, outcome, correlation ID, and safe before/after metadata. Never record passwords, access tokens, refresh tokens, private keys, or full secret values.
