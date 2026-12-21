# Example Guardrails Sample development system

## Canonical instructions
Read [operating instructions](instructions/core.md) and [directory-level workspace](instructions/workspace.md). This page only routes. Details: [project evidence](references/project-evidence.md), [assessment](assessment.md), [capabilities](registry.json), [directory plan](structure-plan.md).

## Where to start

Find the change you are about to make, then read the topics for its domain. A domain only counts as covered once its record in [coverage](coverage.json) links the project rules it produced.

| When you change | Domain | Read first | Project rules |
|---|---|---|---|
| Scope, phase boundary or acceptance criteria change | purpose | — | [rules/project](rules/project/README.md) |
| New module, package layout or dependency direction | architecture | [Architecture and module boundaries](rules/topics/architecture.md); [Naming and domain vocabulary](rules/topics/naming.md); [Code values and their normalisation](rules/topics/code-normalization.md) | [rules/project](rules/project/README.md) |
| Git layout, branch, commit or review process | repository | [Reviews, exceptions and rule maintenance](rules/topics/governance.md) | [rules/project](rules/project/README.md) |
| Authentication, authorization or tenant scope | identity | [Identity, authorization and secrets](rules/topics/security.md) | [rules/project](rules/project/README.md) |
| Schema, migration, write path or audit field | data | [Data access, migrations and auditing](rules/topics/data.md); [Transactions, concurrency and idempotency](rules/topics/transactions.md); [Code values and their normalisation](rules/topics/code-normalization.md); [SQL functions, triggers and aggregates](rules/topics/sql-functions-triggers.md) | [rules/project](rules/project/README.md) |
| HTTP API, DTO, event or error code | contracts | [API and schema contracts](rules/topics/contracts.md); [Messages and background jobs](rules/topics/messaging.md); [Cross-service contracts and their consumers](rules/topics/cross-service-contract.md) | [rules/project](rules/project/README.md) |
| Jobs, retries, timeouts or capacity targets | reliability | [Capacity and dependency protection](rules/topics/capacity.md); [Transactions, concurrency and idempotency](rules/topics/transactions.md) | [rules/project](rules/project/README.md) |
| Secrets, sensitive data or logging of user data | security | [Identity, authorization and secrets](rules/topics/security.md); [Logging and exception handling](rules/topics/logging.md) | [rules/project](rules/project/README.md) |
| UI, forms, tables or interaction states | frontend | — | [rules/project](rules/project/README.md) |
| Test discovery, suites or acceptance evidence | validation | [Test discovery and truthful evidence](rules/topics/testing.md); [Test design and case authoring](rules/topics/test-design.md) | [rules/project](rules/project/README.md) |
| Deployment, runtime configuration or rollback | operations | [Deployment and recovery](rules/topics/operations.md) | [rules/project](rules/project/README.md) |
| Rules, exceptions, AI workflow or approvals | governance | [Reviews, exceptions and rule maintenance](rules/topics/governance.md) | [rules/project](rules/project/README.md) |

## Kiro and Git
Use [Kiro](rules/spec.md) as the sole development workflow and [Git/tasks](rules/git-tasks.md). No alternative flow is generated. [Validated source hashes](kiro-manifest.json) and [adoption settings](integrations.json) remain separate from real client/CI verification.
- [kiro-spec-design](skills/kiro-spec-design/SKILL.md)
- [kiro-spec-impl](skills/kiro-spec-impl/SKILL.md)
- [kiro-spec-init](skills/kiro-spec-init/SKILL.md)
- [kiro-spec-requirements](skills/kiro-spec-requirements/SKILL.md)
- [kiro-spec-status](skills/kiro-spec-status/SKILL.md)
- [kiro-spec-tasks](skills/kiro-spec-tasks/SKILL.md)
- [kiro-steering](skills/kiro-steering/SKILL.md)
- [kiro-steering-custom](skills/kiro-steering-custom/SKILL.md)
- [kiro-validate-design](skills/kiro-validate-design/SKILL.md)
- [kiro-validate-gap](skills/kiro-validate-gap/SKILL.md)

## Writing prompts
Two prompts, kept apart from the workflow skills because they discipline how text and code are written and manage no stage: [dev-mess](prompts/dev-mess/SKILL.md) before any code is written and [func-test-mess](prompts/func-test-mess/SKILL.md) before any functional test is authored. Their client entries are model-triggered; the bodies are hash-checked against [prompt-manifest.json](prompt-manifest.json).

## Rules
- [Architecture and module boundaries](rules/topics/architecture.md)
- [Naming and domain vocabulary](rules/topics/naming.md)
- [Code values and their normalisation](rules/topics/code-normalization.md)
- [Identity, authorization and secrets](rules/topics/security.md)
- [Data access, migrations and auditing](rules/topics/data.md)
- [SQL functions, triggers and aggregates](rules/topics/sql-functions-triggers.md)
- [Transactions, concurrency and idempotency](rules/topics/transactions.md)
- [API and schema contracts](rules/topics/contracts.md)
- [Cross-service contracts and their consumers](rules/topics/cross-service-contract.md)
- [Messages and background jobs](rules/topics/messaging.md)
- [Logging and exception handling](rules/topics/logging.md)
- [Capacity and dependency protection](rules/topics/capacity.md)
- [Test discovery and truthful evidence](rules/topics/testing.md)
- [Test design and case authoring](rules/topics/test-design.md)
- [Deployment and recovery](rules/topics/operations.md)
- [Reviews, exceptions and rule maintenance](rules/topics/governance.md)
- [backend](rules/backend.md)
- [spec](rules/spec.md)
- [Java/Spring standard](rules/java/README.md)

## Supporting workflows and modules
- [change](workflows/change.md)
- [audit](workflows/audit.md)
- [field-trace](workflows/field-trace.md)
- [release](workflows/release.md)
- [rule-maintenance](workflows/rule-maintenance.md)
- [test-design](workflows/test-design.md)
- [Module .](adapters/modules/1.md)

## Project-specific rules and checks
Start from [intake](intake.md): it lists the twelve domains, what to ask, and what evidence to record. Constraints that belong to this project go in [project rules](rules/project/README.md) with a traceable source; a constraint that can be checked automatically gets a script under [project checks](checks/README.md). Record the decision behind each constraint in the [decision log](decisions.md), then cite its ADR-### id from the rule. Never rewrite the generic topics to look project-specific. Verification plans go in the [test design](test-design.md): cite the rule each case derives from, and cite the test file and line behind every coverage claim, because a test method name does not state what it asserts. Confirm the tools each layer needs per [tooling](references/tooling.md); a missing browser or combinator makes that layer pending, never passed.

## Checks
Read [tool boundaries](tools/README.md) and [local gates](gates/README.md). Run `node .ai/tools/ai.mjs check` for read-only structural self-check; `check --ready` also reports unresolved decisions/Git/Jira readiness. Hooks, CI, commit, push and network operations are never enabled by generation.
