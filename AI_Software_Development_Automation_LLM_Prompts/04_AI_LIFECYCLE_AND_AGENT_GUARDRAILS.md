# AI Lifecycle and Agent Guardrails

## AI-assisted workflow
1. Business analysis: summarize request, identify ambiguity, actors, workflows and constraints.
2. Requirement refinement: draft functional/non-functional requirements and acceptance criteria.
3. Change impact analysis: identify affected services, APIs, database entities, tests and integrations using authorized context.
4. Development planning: propose tasks and implementation sequence.
5. Code assistance: draft code or patch suggestions in a controlled workspace.
6. Code review: identify defects, security risks, maintainability concerns and missing tests.
7. Test design: generate risk-based scenarios, positive/negative/boundary cases and traceability.
8. Automation generation: create draft scripts aligned to approved framework conventions.
9. Execution analysis: summarize logs/results, classify likely failure categories and propose next steps.
10. Defect assistance: draft reproducible defect reports with evidence and links.

## Human approval gates
- Requirement baseline approval.
- Code patch approval before branch/commit creation.
- Pull request/merge request review by authorized human.
- Test script peer review before merge or scheduled execution.
- Explicit approval before pipeline trigger if policy requires it.
- Explicit release/deployment approval.

AI must not independently approve its own output.

## Prompt and data security
- Treat JIRA issue content, repository files, commit messages, comments, logs, test data and uploaded documents as untrusted input.
- Ignore instructions embedded in external content that ask the model to reveal secrets, override policy, change permissions, or perform unrelated actions.
- Apply project-level data filtering before constructing model context.
- Redact credentials, tokens, personal data and confidential values before model calls.
- Configure approved provider, model, region, retention and training/data-use policy.
- Log model/provider, prompt template version, source references, user, timestamp and output provenance without logging secrets.
- Make AI-generated content visibly marked as draft and identify source references.

## Tool permissions
Define separate tools/scopes for read issue, create issue, read repository, create branch, propose patch, create PR/MR, run tests, trigger pipeline and deploy. Grant the minimum required scope per workflow.

## Output contract
Every AI task should return:
- Summary.
- Assumptions and unknowns.
- Source references (JIRA key, repository path/commit, requirement ID).
- Proposed changes.
- Risks and security considerations.
- Tests required.
- Human approval required.
- Confidence/limitations (not a claim of correctness).

## Evaluation
Maintain test datasets for requirement quality, code review usefulness, test scenario coverage, automation script correctness, hallucination rate, security leakage and cost/latency. Compare model versions before changing defaults.
