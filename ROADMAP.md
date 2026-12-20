# Roadmap

> Status: v1.0.0 public release · 2026-12-15
> Current version: 1.0.0. The pre-open-source 4.x history remains in `CHANGELOG.md`. This file defines the first public release, what it deliberately excludes, and how the project grows after it. A capability not listed here is not a commitment.

## 1. Positioning

AI Dev Guardrails is a repository-level guardrail toolkit for teams using AI to write code. It turns the mistakes AI commonly makes in real projects into readable rules, workflow entries, executable checks and traceable evidence.

It is not:

- an AI model, coding agent runtime or code generator;
- a system that auto-approves, auto-merges or replaces human review;
- a hosted SaaS, an IDE plugin or a rule marketplace.

Working principles:

- Repository files are the single source of truth; the toolkit does not depend on any chat or tool's memory.
- Real, reproducible project experience comes before generic prompt collections.
- Automated checks only claim what they can actually prove; judgement calls stay human.
- Generated output is upgradeable, reviewable and rollback-safe; user customisations are preserved.
- Project-specific rules live in the project, while the toolkit carries the reusable method.

## 2. v1.0.0 — first public release

The first public release packages the toolkit that is already being used on real Java/Spring projects. The goal is reliability and distributability, not new surface area.

### Scope

- **Standards and rules:** generated `.ai` instructions, reusable topic rules, Java/Spring standards, project-rule slots, ADR/source links, coverage and capability records.
- **Project setup:** new Java monolith and Spring Cloud projects, analysis of existing projects, single-repository and multi-repository workspaces.
- **Workflow:** the Kiro-style requirements, design, tasks and implementation workflow; the two writing prompts; thin Codex/Claude client entries.
- **Checks:** initialization and upgrade with provenance, structural self-check, scan, verification, commit/push gates, delivery receipts, CI templates, multi-repository snapshot checks, field/contract/message review and the nightly audit.
- **Distribution:** source repository, templates and examples. Generation runs through the bundled Node entry points.

### v1 decisions

| Decision | v1.0.0 | Status |
|---|---|---|
| Public version | v1.0.0; the pre-open-source 4.x history remains in `CHANGELOG.md` | **Confirmed** 2026-12-15 |
| New-project languages | Java/Spring Boot and Spring Cloud only | In v1.0.0 |
| Existing projects | Analysed on their actual stack; no promise of new-project standards for other languages | In v1.0.0 |
| Development workflow | One Kiro-style workflow; no parallel workflow | In v1.0.0 |
| Clients | Codex and Claude adapters are supported; other `AGENTS.md`-compatible tools are not verified | In v1.0.0 |
| Task tracking | Git is supported; live Jira integration is not part of the v1 support matrix | In v1.0.0 |
| Distribution | Git repository plus bundled Node entry points; npm/npx CLI is deferred | In v1.0.0 |
| MCP | Not in v1; it may later be a read-only adapter, never the source of truth | Not in v1.0.0 |
| License | MIT; bundled Kiro and prompt assets retain their provenance manifests and NOTICE files | **Confirmed** |

### Out of scope for v1

- New-project scaffolding for TypeScript, Python, Go or other stacks.
- A plugin marketplace, IDE extension, hosted dashboard or central rule service.
- Automatic approvals, automatic merges, automatic production actions or background writes to external systems.
- Any competing development workflow alongside Kiro.
- Language-specific analysis guarantees for non-Java existing projects.
- A promise that the tool can prevent every AI mistake; it can only make specific failure modes visible and checkable.

### Release gates

The release gates for v1.0.0:

- [x] GitHub Actions runs the suite on Windows and Linux with Node 22: Windows 125/125 passed; Ubuntu 124 passed and the single Windows-only batch-wrapper test is explicitly skipped.
- [x] The quick start was exercised for a new and an existing project (`init → check`), and the gate and upgrade paths are covered by the regression suite on Windows and Linux.
- [x] MIT is declared in LICENSE; bundled Kiro and prompt assets retain their provenance manifests and NOTICE files.
- [x] Public files contain no local absolute paths, personal data, credentials or private project evidence; generated examples use generic names.
- [x] The README, quick start, compatibility boundaries and known limitations are complete and accurate.
- [x] An English overview/README exists for the public entry point; the detailed rules may remain Chinese for v1.
- [x] License, contributing guide, security policy, code of conduct and issue/PR templates are present.
- [x] The version number, changelog, release notes and public tag agree; the release has a clean, reviewable first history.
- [x] No new feature work is merged during the final release freeze.

### v1 release checklist (execution order)

1. Freeze the feature scope and resolve the license/licence-provenance question.
2. Make the test suite and CI trustworthy; fix test isolation and remaining failures.
3. Finish repository hygiene: paths, names, history, notices, secrets and license files.
4. Finish public documentation and examples; verify the quick start from a fresh clone.
5. Set the public version and metadata, tag v1.0.0, and publish the repository.

## 3. After v1

Milestones are ordered by value, not by calendar dates. Each one should ship only when its own acceptance criteria and tests are met.

### v1.1 — Adoption

Goal: make the toolkit easy to install and understand without reading its internals.

- Provide a GitHub-downloadable distribution (source/release) and a one-command initialization path.
- Expand the English quick start and documentation; keep a maintained Chinese version.
- Add a small runnable sample project and a short "what this prevents" guide for new readers.
- Provide official adapters or verified recipes for more clients (for example Cursor and Copilot) without changing the core rules.
- Improve diagnostics and machine-readable output for use from scripts and CI.
- Add installation and troubleshooting guidance for Windows, Linux and macOS.

### v1.2 — Team collaboration

Goal: make the guardrails useful throughout a change, not only at repository setup.

- A review kit for collecting evidence, review checklists and hand-offs around a change.
- Stronger PR/CI integration: review summaries that point to the rule, the check and the evidence.
- Project-rule lifecycle: superseding rules, ADRs, stale-rule detection and archiving.
- Deeper multi-repository orchestration and cross-repository verification.
- Optional task-management integrations after their live behaviour is verified.

### v2.0 — Multi-stack and extension points

Goal: carry the method beyond the first supported stack without losing its evidence discipline.

- New-project standards for additional languages, as separate language packs with their own checks and tests (priority to be decided from user evidence).
- Versioned rule-pack distribution for independent repositories.
- Extension points for project-specific checks and adapters, without forking the toolkit.
- Optional read-only MCP adapter for discovery and rule lookup; files and the CLI remain the source of truth.

### Later / exploratory

Only pursue after demonstrated demand:

- Rule-pack registry and discovery.
- Enterprise policy and reporting integrations.
- Additional agent/client runtimes and workflow adapters.
- Hosted services or dashboards, if they can be added without creating a second source of truth.

## 4. Non-goals

- Becoming an agent runtime or choosing a model provider.
- Replacing code review, security review or human accountability.
- Automatically approving its own work or merging without human authorisation.
- Copying a customer's business rules or data into the public toolkit.
- Guaranteeing correctness through checks alone.

## 5. Versioning and governance

- Use semantic versioning for public releases: breaking changes in major versions, features in minor versions, fixes in patches.
- v1.0.0 is the first public version. Pre-open-source 4.x entries remain historical context in `CHANGELOG.md`.
- Roadmap items require an issue or accepted proposal with a user problem and a testable outcome before implementation.
- Release scope is frozen; proposals outside the current release go to the next milestone.
- Changes to this document go through normal review. It describes intent, not a promise of dates.

## 6. v1.0.0 release record

- Released 2026-12-15.
- Source: <https://github.com/seadogwang/ai-dev-guardrails>
- Verification: the complete test suite runs on GitHub Actions with Node 22 on Ubuntu and Windows; the Actions tab holds the current results.
- Bundled Kiro and prompt assets are included by the project author with their provenance manifests and NOTICE files. Review those notices if redistributing them.
