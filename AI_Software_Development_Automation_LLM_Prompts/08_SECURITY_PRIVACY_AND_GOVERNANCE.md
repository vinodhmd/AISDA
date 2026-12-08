# Security, Privacy and Governance

## Identity and access
- Use secure authentication, MFA support for privileged accounts, session expiry and revocation.
- Enforce server-side RBAC plus project/repository/environment scope.
- Deny by default and validate every object access.
- Keep Admin actions auditable and separate routine work from privileged configuration.

## Integration secrets
- Use OAuth/app installation or narrowly scoped tokens.
- Encrypt tokens at rest or store in a secrets manager.
- Display only masked credential metadata.
- Never place secrets in browser code, URLs, prompts, logs, source code or test artifacts.
- Provide disconnect, rotation and revocation procedures.

## AI governance
- Define approved models, data residency, retention, budget, provider terms and permitted data classes.
- Redact secrets and sensitive data before inference.
- Treat retrieved issue/code content as untrusted data.
- Record model, prompt version, user, source references and approvals.
- AI outputs remain suggestions until reviewed by a human.
- Define policy for code ownership, licensing, generated dependencies and security scanning.

## Code execution
- Isolate runners, limit resources, restrict network access, scan dependencies and retain execution provenance.
- Do not run arbitrary code on the web server.
- Separate non-production and production credentials and networks.
- Require approvals for protected branch, merge and deployment actions.

## Application security
- Protect against CSRF, XSS, SQL injection, SSRF, IDOR, mass assignment, replay attacks and privilege escalation.
- Validate webhook signatures and event freshness.
- Apply rate limits and timeouts.
- Use secure headers, HTTPS, dependency scanning and secret scanning.
- Avoid leaking internal stack traces.

## Data governance
- Classify requirement, source code, logs, test data, user data and credentials.
- Define retention/deletion and export rules.
- Restrict access to source code and artifacts by repository/project scope.
- Avoid sending confidential source code to external LLMs unless explicitly approved.
- Maintain backup, recovery and incident response procedures.

## Security acceptance tests
- Viewer attempts mutation: denied.
- Standard User attempts Admin action: denied.
- User accesses another project's issue/repository/artifact: denied.
- Revoked integration token cannot be reused.
- Forged or replayed webhook rejected/deduplicated.
- Prompt injection in JIRA issue or README cannot override platform policies.
- Runner cannot access host filesystem, other projects or unapproved network destinations.
- No secret appears in UI, API response, logs, model prompt or test artifacts.
