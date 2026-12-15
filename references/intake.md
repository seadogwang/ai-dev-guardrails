# Intake and Coverage Checklist

Use this checklist internally, not as a form the user must complete in one sitting. Gather evidence first for existing projects; use conversational discovery for new projects. Record every domain, explaining conditional domains that do not apply.

Two entrypoints: existing projects are analyzed first, then gaps/conflicts are asked with choices or free text. New projects currently support Java/Spring only: offer the editable feature-first Spring Boot directory plan directly; Spring Cloud requires user-supplied service responsibilities, dependencies, directory/repository boundaries and data ownership. Never invent services. Use the validated Kiro skills only, Git always, Jira by explicit selection. Default checks are non-destructive; Hook/CI/commit/push are separate actions. Record choices without turning silence into approval.

| ID | Domain | Questions for new projects | Evidence for existing projects |
|---|---|---|---|
| purpose | Goals and scope | Who is this for? What must this phase deliver, and what is out of scope? | README, requirements, acceptance criteria |
| architecture | Stack and modules | Is the stack decided or are recommendations needed? What are module responsibilities and dependencies? | Build manifests, locks, module structure, design decisions |
| repository | Repository and collaboration | Single or multiple repositories? Branch, commit, review, and release conventions? | Git boundaries, contribution guides, workflow configuration |
| identity | Identity and authorization | Who may do what? Multiple tenants or isolation boundaries? Is absence of authentication intentional? | Authentication entrypoints, permission checks, scope propagation, rejection tests |
| data | Data and migrations | What is stored? What must not be lost or duplicated? Migration and auditing requirements? | Models, DDL, migrations, transactions, data lifecycle |
| contracts | Interfaces and integrations | Who consumes interfaces? Compatibility, errors, idempotency, and external dependencies? | OpenAPI, routes, DTOs, message definitions |
| reliability | Reliability and capacity | Concurrency, timeouts, retries, recovery, and explicit capacity/SLO targets? | Jobs, queues, resource configuration, load-test and monitoring evidence |
| security | Security and sensitive information | Sensitive data, secrets management, log redaction, and organizational requirements? | Security design, variable names, logging policies; never secret values |
| frontend | UI and interactions | Is there a UI? Design system, accessibility, state, and form conventions? | Components, routing, design standards, interaction tests |
| validation | Testing and delivery evidence | How is acceptance determined? Required suites and test environments? | Test scripts, discovery/exclusion configuration, recent results |
| operations | Environments and releases | Deployment targets, configuration, rollback, and migration ownership? | Deployment manifests, operations guides, CI/CD |
| governance | AI collaboration and rule maintenance | AI tools, response language, change permissions, and exception owners? | Client entrypoints, existing rules, contribution guides |

## Record each domain

- `id`: An ID from the table above.
- `status`: `confirmed`, `pending`, `conflict`, or `not-applicable`.
- `summary`: Established conclusions or the missing decision.
- `evidence`: File paths and line numbers where available, a summary of the user's answer, or an approved decision reference. Recommendations are not approval evidence.
- `reason`: Impact and next question for pending/conflicting items, or a reason for non-applicability.

Confirmed does not require the user to approve every observation again. Evidence can establish implementation facts, but converting them into new mandatory requirements needs a clear basis. “No numeric SLO currently defined” can be a confirmed answer; do not invent targets. Unknown and not applicable are distinct.

## Where the answers land

Generate `.ai/intake.md` from this checklist and work through it with the user. Then:

- A **binding constraint** becomes `.ai/rules/project/<PR-###>-<slug>.md` with a non-empty `source` and a link from the project-rule router. Existing projects cite inspection evidence; new projects cite an `ADR-###`.
- The **decision itself** goes to `.ai/decisions.md` with a status, an ISO date and a human owner. Record alternatives and consequences while they are still known.
- A constraint that can be verified mechanically also gets `.ai/checks/<name>.mjs`.
- The **status** of every domain is written to `coverage.json`; details and commands go to `references/project-evidence.md`; module specifics go to `adapters/modules/`.

Do not park a project constraint in the generic topic files: those are upgraded with the template and your edits would be overwritten or silently diverge.

## Rules, process and tool completeness

For each domain, record separately: normative rules, execution/review protocol, automatic check coverage, required behavior/manual evidence, and project adaptation. A paragraph mentioning a topic is not a substitute for an executable entrypoint. A tool's presence is not proof it is configured or enabled. Use the [capability matrix](capabilities.md); retain unselected capabilities with explicit reasons. Inspect real test discovery/report format before configuring verification. Do not ask again for known architecture choices or conflate adoption of a checker with installation of a new code formatter.

## Example rounds

First round for a new project:
1. What is the project's purpose, and which scenarios must this phase support?
2. Who are the primary users? Are multiple organizations or tenants involved?
3. Is the technology stack already selected, or would you like recommendations?

Gap question for an existing project:
“The code filters by tenantId, but the interface specification does not define its trusted source. Should it come from the signed-in identity or the calling application? This determines authorization and query rules.”

If the user defers a decision, mark it pending, identify dependent rules, and continue independent sections. Do not select an answer on their behalf.
