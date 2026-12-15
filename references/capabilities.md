# Capability coverage and adaptation

A complete template provides a path for every capability, not unconditional integration with every possible service.

| Capability | Rule/process | Executable evidence |
|---|---|---|
| Domain/architecture/naming | ARCH, NAME; change design and module adaptation | Build, contract, vocabulary and behavior checks selected by project |
| Code values | NORM; registration, entry-point normalisation, exact comparison | `CODE-*` scanner rules at three strengths; the contract library declared in `.ai/scan.json` |
| Identity/isolation | SEC; threat/scope review | Cross-scope tests and secret candidates |
| Data/audit fields | DATA; schema and every write mechanism inventory | Real migration and trusted actor assertions |
| Transactions/precision | TX; invariant/failure review | Concurrent, duplicate, rollback and boundary cases |
| Contracts | API; compatibility review | Consumer/producer, errors and schema behavior |
| Messages/jobs | MSG; replay/recovery design | Duplicate, crash, out-of-order and live transport |
| Logs/errors | LOG; diagnostics review | Text candidates plus real redaction/error tests |
| Capacity | CAP; actual usage and targets | Measurements and dependency failure behavior |
| UI | UI-F, UI-I, UI-R; interaction/visual checklist | Rendered themes/locales/windows and keyboard/tests |
| Test truth | TEST; discovery inventory | Fresh JUnit, expected cases and exact approved skips |
| Operations | OPS; release/restore workflow | Artifact, reconciliation and recovery evidence |
| Governance | GOV; review/rule maintenance | Registry/links, managed sync and exception validation |
| Project-specific rules | PR; frontmatter id/source contract | `check` validates ids, source, router links and declared check scripts |
| Project checks | PR, TEST; project-owned scripts | Isolated subprocess run, severity handling and exact waivers |
| Intake checklist | GOV; twelve-domain interview | Generated checklist plus `coverage.json` status per domain |
| Decision log | GOV; ADR entry format and human ownership | `check` validates ids, status, ISO date, owner and rule cross-references |
| Multi-repository workspace | REPO; commit ownership and no nesting | Registry of repositories, generated child entry blocks, per-repository hooks and index scanning |
| Local gates | GOV, TEST; opt-in installation | Three hooks over the index, each outgoing commit and the commit subject; every finding reported with file, line, rule, fingerprint and advice |
| Push-time verification | GOV, TEST; the project's suites in `.ai/verification.json` | Build and test suites run in a clean checkout of the pushed tip inside `push.budgetMs`; no suites is reported, and blocks when `push.requireSuites` is set |
| Gate self-protection | GOV; the gate's own files | `GATE-CHANGE` refuses a gate edit folded into a business change; `EXCEPTION-ADDED` names waivers a change adds; `check` compares gate code with its recorded baseline |
| Commit convention | GOV; the team's decision in `.ai/gates/config.json` | `commit-msg` hook plus push/CI checks; nothing enforced while the policy is pending |
| Migrations | DATA; tree-level comparison | Published migrations immutable, versions unique and increasing, Flyway naming |
| Server-side gate | GOV, OPS; inactive templates under `.ai/ci` | `gate ci` runs the push gate's judgement at one revision and refuses to run without a base |
| Delivery receipt | GOV, TEST; `ship` before asking for a merge | Receipt bound to the commit with real test counts and report hashes; verified against the merge request head |
| Client discovery | GOV; actual supported client adoption | Root blocks supplied; other paths need adaptation |
| CI/protected merge | GOV, OPS; team trust controls | Templates are supplied; enforcement (runner, required check) is pending until adopted, never inferred from local files |
| Kiro workflow | GOV; canonical reference skills and staged specifications | Exact 10-skill inventory, source hashes and approval-order checks; human approval remains external evidence |
| Writing prompts | GOV, TEST; `dev-mess` self-review before code, `func-test-mess` M-E-S-S authoring before functional tests | Separate inventory and source hashes verified by `check`; client entries must point at the canonical body and stay model-triggered; an unregistered prompt directory fails |
| Java standards | Common Java/Spring constraints, selected persistence and architecture | New Java only; existing projects use observed stack and applicable rules |
| Directory planning | Existing structure preserved; new feature-first defaults editable | Actual directory markers for declared modules/services; no application bootstrap claim |
| Git/task management | Git mandatory; Jira optional with Git fallback | Target-root checks; explicit new-project Git init only; no automatic hooks, commits or external writes |

Registry states: included (assets supplied, adoption not guaranteed), pending (decision/adaptation needed), not-applicable (explicit reason). Coverage separately uses confirmed/pending/conflict/not-applicable with evidence. A confirmed domain can still have implementation remediation; explain this in assessment.

Project adaptation covers actual module paths, trusted contexts, write mechanisms, API/errors, logs, test discovery and report paths. The generator does not guess them from language names.

A constraint has one destination: `.ai/rules/project/`. If it can be verified mechanically it also gets a `.ai/checks/<name>.mjs`. The decision behind it goes to `.ai/decisions.md`. Keep the generic topics as the upgradeable baseline; a project rule narrows a baseline and cites it, and does not silently replace it.

Optional external integrations are accounted for as pending or justified N/A. Alternative development workflows are not supported by this template. A missing selected rule, module adapter, Kiro skill, tool or registry entry is a failure. Replacing detailed rules with a paragraph is not successful adaptation.
