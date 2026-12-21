# Getting started

AI Dev Guardrails turns recurring AI development failures into repository rules, a Kiro-style workflow, executable checks and reviewable evidence. This guide walks through a first initialization and shows how to inspect what was generated before relying on it.

简体中文版：[快速开始](getting-started.zh-CN.md)

## Requirements

- Node.js 22 (the validated runtime)
- Git, which generated readiness and gate checks use
- a GitHub checkout or ZIP download; no npm install or registry account is needed
- new-project standards cover Java/Spring Boot and Spring Cloud; existing projects are analysed on their actual stack

Initialization creates files and directories. It does not build an application, install hooks or CI, commit, push or call external services.

Platform-specific setup and troubleshooting are covered in [Installation and troubleshooting](installation.md).

## 1. Get the toolkit

Use the GitHub repository directly (`Code → Download ZIP`) or clone it:

```sh
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails
```

The local entry point works without installing anything:

```sh
node bin/ai-dev-guardrails.mjs --help
node bin/ai-dev-guardrails.mjs doctor
```

## 2. Choose a starter configuration

| Situation | Configuration |
| --- | --- |
| New Java monolith | `project.example.json` |
| Existing repository | `existing.example.json` |
| New Spring Cloud workspace | `cloud.example.json` |
| Multi-repository workspace | `workspace.example.json` |

The target directory must already exist. Use an empty directory for a new project. For an existing project, the target is that project and the generator preserves unmanaged files while reporting skipped files.

## 3. Preview, then write

```sh
mkdir example

# Preview only: no files are written
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example

# Write the standards and directory plan, then run the read-only structural self-check
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write
```

`--check` compares the generated baseline only; it is not a business-compliance check. Use `--upgrade` rather than `--write` to update a project that already has generated provenance and possibly local edits.

## 4. What was generated

The generated `.ai/README.md` is the routing index. The main areas are:

- `.ai/instructions/` — working instructions and workspace overview;
- `.ai/rules/` — topic rules, Java/Spring standards and the project-rule slot;
- `.ai/workflows/` — the Kiro-style workflow and audit flows;
- `.ai/skills/` and `.ai/prompts/` — Kiro skills and the two writing prompts;
- `.ai/tools/ai.mjs` — structural checks, scans, verification and gate commands;
- `.ai/checks/` — project-owned checks discovered and run by `check`;
- `.ai/gates/` and `.ai/ci/` — hook and CI templates, not active until adopted;
- `.kiro/specs/` — where Kiro specifications are created;
- `AGENTS.md`, `CLAUDE.md` or both — thin client entry points; the canonical instructions remain under `.ai/`.

Generated rules describe the baseline. They do not replace a product decision, a reviewed design or a passing business test.

## 5. First checks

From the generated project:

```sh
node .ai/tools/ai.mjs check
node .ai/tools/ai.mjs check --ready
node .ai/tools/ai.mjs doctor
node .ai/tools/ai.mjs scan --all
```

- `check` validates the repository structure, links, project rules, decisions and project checks.
- `check --ready` additionally fails on pending coverage, capabilities or configured suites.
- `doctor` reports repository integrity, local hook state and tool prerequisites; client loading, CI and branch protection remain unverified by design.
- `scan --all` reports limited candidate findings. It is not a complete security or business review.
- `verify` starts in plan mode; `verify --run` executes only configured suites and requires fresh execution evidence.

Hooks and CI are not installed automatically. Review `.ai/gates/README.md` and `.ai/ci/` before enabling them. After generated rules are reviewed, remove stale placeholders and fill `.ai/verification.json` with real project commands.

## 6. Use it while developing

Read the selected client entry (`AGENTS.md` or `CLAUDE.md`) first. It routes to `.ai/instructions/core.md` and `.ai/instructions/workspace.md`. For a change, follow the Kiro-style path from requirements through design and tasks to implementation; record permanent constraints in `.ai/rules/project/` and decisions in `.ai/decisions.md`.

Project-specific checks belong in `.ai/checks/`. Their JSON finding contract is documented in the generated `.ai/tools/README.md`. Keep implementation evidence and expected test cases explicit; a successful check is not an automatic approval.

## 7. Existing projects and upgrades

For an existing repository, use `existing.example.json` and review the preview before writing. The generator discovers and preserves existing files instead of overwriting them. To update a project that already contains generated provenance, use `--upgrade` and review the preserved local edits and conflicts it reports.

## 8. Limits to keep in mind

- The toolkit is not an AI model, a code generator or an automatic approval system.
- Initialization does not make an application build or pass its business tests.
- Structural checks make specific failure modes visible; they do not certify semantics, security or production readiness.
- Generated client loading, CI adoption and branch protection are separate decisions.

## Next steps

- [Sample project](../samples/java-spring/README.md) — a small Spring Boot app with generated guardrails.
- [What this prevents](what-this-prevents.md) — six failure modes and the checks that surface them.
- [Client recipes](../clients/README.md) — thin Cursor and Copilot entry points.
- [Third-party verification recipes](../recipes/verification/README.md) — optional PMD CPD, PIT, Pact and Schemathesis guidance for Java projects.
- [Scripts and CI](automation.md) — JSON output, exit codes and CI examples.
- [Installation and troubleshooting](installation.md) — Windows, Linux and macOS setup and fixes.
- [README](../README.md) — Chinese reference for the toolchain and generated project.
- [English README](../README.en.md) — feature overview and repository layout.
- [Roadmap](../ROADMAP.md) — release scope and later milestones.
- [Contributing](../CONTRIBUTING.md) — tests and repository conventions.
