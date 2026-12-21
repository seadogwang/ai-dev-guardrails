# Intake checklist

Work through the twelve domains below **before** writing project rules. This is an interview and
evidence list, not a form the user must fill in one sitting.

## Rules of engagement

1. **Existing project: look first.** Inspect the real build, module ownership, authentication, write
   paths, migrations, logging, tests and deployment before asking anything. Do not infer whole-repo
   consistency from one sample.
2. **New project: ask, never invent.** Provide options and tradeoffs. An architect or an approved
   decision record supplies architecture and constraints; the AI only records them.
3. **At most three related questions per round.** Offer short choices and allow free text or "undecided".
   Never repeat a question the user already answered.
4. **Silence is not approval, and a recommendation is not a decision.** Record it as `pending`.
5. **Record as you go**, not at the end. Update the files named in the last column while the answer is
   still fresh, then re-read the next domain.

## Domains

| Domain | New project: ask | Existing project: evidence | Record in |
|---|---|---|---|
| purpose | What must this phase deliver, and what is explicitly out of scope? | README, requirements, acceptance criteria | `.ai/coverage.json` record `purpose` |
| architecture | Is the stack decided, or are recommendations needed? What are the module responsibilities and dependency directions? | Build manifests, module structure, design decisions | `.ai/coverage.json` record `architecture` |
| repository | Single or multiple repositories? Branch, commit, review and release conventions? Who owns each repository? | Git boundaries, contribution guides, workflow configuration | `.ai/coverage.json` record `repository` |
| identity | Who may do what? Are there multiple tenants or isolation boundaries? Is missing authentication intentional? | Authentication entrypoints, permission checks, scope propagation, rejection tests | `.ai/coverage.json` record `identity` |
| data | What is stored, and what must never be lost or duplicated? Migration and audit-field requirements? Which write paths exist? | Models, DDL, migrations, write mechanisms, trusted actor sources | `.ai/coverage.json` record `data` |
| contracts | Who consumes the interfaces? Compatibility, error, idempotency and external dependency requirements? | OpenAPI, routes, DTOs, message definitions | `.ai/coverage.json` record `contracts` |
| reliability | Concurrency, timeout, retry and recovery expectations? Explicit capacity or SLO targets? | Jobs, queues, resource configuration, load-test and monitoring evidence | `.ai/coverage.json` record `reliability` |
| security | Which data is sensitive? How are secrets managed, and what must be redacted from logs? Organizational requirements? | Security design, variable names, logging policy; never record secret values | `.ai/coverage.json` record `security` |
| frontend | Is there a UI? Design system, accessibility target, state and form conventions? | Components, routing, design standards, interaction tests | `.ai/coverage.json` record `frontend` |
| validation | How is acceptance determined? Which suites and environments are required? | Test scripts, discovery/exclusion configuration, recent results | `.ai/coverage.json` record `validation` |
| operations | Deployment targets, configuration, rollback and migration ownership? | Deployment manifests, operations guides, CI/CD | `.ai/coverage.json` record `operations` |
| governance | Which AI tools and clients are used? Response language, change permissions and exception owners? | Client entrypoints, existing rules, contribution guides | `.ai/coverage.json` record `governance` |

## Where the result goes

| Kind of result | Destination |
|---|---|
| A binding constraint for this project | `.ai/rules/project/<PR-###>-<slug>.md` (see [project rules](rules/project/README.md)) |
| The decision behind a constraint | `.ai/decisions.md` as an `ADR-###` entry with status, date and a human owner |
| A decision, command or file reference used as evidence | `.ai/references/project-evidence.md` |
| Module-specific entrypoints, ownership and test discovery | `.ai/adapters/modules/` |
| Executable suites, report paths and expected cases | `.ai/verification.json` |
| The status of each domain (`confirmed` / `pending` / `conflict` / `not-applicable`) | `.ai/coverage.json` |
| An issue that can be checked automatically | `.ai/checks/<name>.mjs` (see [project checks](checks/README.md)) |

## Done when

- All twelve domains have a status, a one-line conclusion, and evidence or an explained gap.
- Every `pending` or `conflict` item names the rules that depend on it.
- Every project rule in `.ai/rules/project/` cites a real source and is linked from its router.
- `.ai/assessment.md` states `draft` while anything above is still open. Do not claim completeness
  before the work is actually complete.