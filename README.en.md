# AI Dev Guardrails — 1.0.0

English | [简体中文](README.md)

AI Dev Guardrails is a repository-level toolkit for teams using coding agents. It turns recurring AI development failures into readable project rules, a Kiro-style workflow, executable checks and traceable evidence.

It is not an AI model, a code generator, or an automatic approval system. The repository currently targets Java/Spring Boot and Spring Cloud projects, and can analyse existing projects. Generating a project's standards does not produce a runnable application.

## Why

AI coding tools are confident, fast, and easy to use in ways that leave expensive gaps in a team repository:

- changing code without reading the surrounding decision;
- treating compilation or a rendered page as a completed feature;
- changing tests to match an implementation, or leaving tests empty;
- changing one caller and missing the other consumers;
- fixing a state machine, a transaction or a retry path only once;
- using today's date to infer an earlier billing or quota period;
- writing `approved` or `ready` without a human decision;
- losing context between sessions and leaving no hand-off;
- testing a mock or a page skeleton instead of the real entry point.

The toolkit makes these conditions visible through project-specific rules, reviewable plans, and checks that run in the repository. It does not claim to detect every possible mistake.

## What is included

- **Standards:** generated `.ai` instructions, topic rules, Java/Spring standards, project-rule slots, decision records and coverage records.
- **Workflow:** the Kiro-style requirements, design, tasks and implementation flow; two writing prompts (`dev-mess`, `func-test-mess`); thin Codex/Claude client entries.
- **Checks:** initialization, upgrade and provenance; structural check; scan; verification; commit and push gates; delivery receipts; CI templates; multi-repository checks; field, contract and message review.
- **Agents and tools:** starter configs for new Java monoliths, Spring Cloud projects, existing projects and multi-repository workspaces.

## Quick start

Requirements: Node.js 22 and Git. Download the repository from GitHub (Code → Download ZIP) or clone it:

```powershell
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails
```

Then use the local initialization entry point:

```powershell
node bin/ai-dev-guardrails.mjs --help
node bin/ai-dev-guardrails.mjs init --config project.example.json --target D:/work/example
node bin/ai-dev-guardrails.mjs init --config project.example.json --target D:/work/example --write
```

`--config` accepts a local path or a repository example name: `project.example.json`, `existing.example.json`, `cloud.example.json`, `workspace.example.json`. The target directory must already exist. Previews do not write files; `--write` generates the standards and directories. This project is distributed through GitHub source and release downloads, not npm.

For a complete first-run walkthrough, generated artifacts and check boundaries, see [Getting started](docs/getting-started.md).

For an existing repository, use `existing.example.json`; for a Spring Cloud workspace, use `cloud.example.json`. The target of `existing.example.json` is the existing project itself. Review the preview before using `--write` on a repository that has its own files; the generator preserves unmanaged files and reports skipped files.

After generation, the project contains its own checker and documentation:

```powershell
node .ai/tools/ai.mjs check
node .ai/tools/ai.mjs check --ready
```

Read the generated `.ai/README.md` before enabling hooks or CI. Initialization does not install hooks, enable branch protection, commit, push or call external services.

## v1.0.0 boundaries

- New-project standards are Java/Spring Boot and Spring Cloud only.
- The development workflow is the Kiro-style workflow; there is no parallel workflow.
- Codex and Claude client adapters are supported; other `AGENTS.md`-compatible tools are not verified.
- Git is the supported task-tracking source; live Jira integration is not part of the v1 support matrix.
- Distribution: GitHub source and release downloads; npm publication is not part of this project.
- MCP is not part of v1. A later adapter may expose read-only lookup, but files and the CLI remain the source of truth.
- Language-specific analysis guarantees for existing non-Java projects are not provided.

See [ROADMAP.md](ROADMAP.md) for the full v1 scope, release gates and later milestones.

## Repository layout

| Path | Purpose |
|---|---|
| `init.mjs` | Generate and upgrade a project's `.ai` standards and directory layout |
| `runtime/` | Checks, gates, verification, migration and review tools |
| `templates/` | Reusable standards, topics, workflows and report templates |
| `references/` | Intake, delivery and technology-baseline guidance |
| `docs/` | Task-oriented getting-started and adoption guides |
| `clients/` | Copy-in Cursor and Copilot entry-point recipes |
| `recipes/verification/` | Optional project-level third-party verification recipes and CI reference |
| `samples/java-spring/` | Small runnable Spring Boot sample with generated guardrails |
| `assets/` | Kiro skills and writing prompts with their source manifests |
| `*.test.mjs` | The toolkit's regression suite |
| `VALIDATION.md` | Historical validation records |
| `CHANGELOG.md` | Version history |

## Documentation

- [Getting started](docs/getting-started.md) — first run, generated artifacts, checks and boundaries.
- [快速开始（中文）](docs/getting-started.zh-CN.md) — 中文首次使用指南。
- [Sample project](samples/java-spring/README.md) — a small Spring Boot app with generated guardrails.
- [What this prevents](docs/what-this-prevents.md) — failure modes and the evidence that exposes them.
- [Client recipes](clients/README.md) — verified entry-point recipes for Cursor and Copilot.
- [Third-party verification recipes](recipes/verification/README.md) — optional PMD CPD, PIT, Pact and Schemathesis guidance for target Java projects.
- [Scripts and CI](docs/automation.md) — JSON output, exit codes and CI examples.
- [Installation and troubleshooting](docs/installation.md) — Windows, Linux and macOS setup and fixes.
- [简体中文 README](README.md) — the detailed reference for the current toolchain and generated project.
- [Roadmap](ROADMAP.md) — what v1 includes, excludes and plans next.
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of conduct](CODE_OF_CONDUCT.md)

## License and bundled assets

The project's original code and documentation are released under the [MIT License](LICENSE).

The Kiro skills and writing prompts under `assets/` were supplied by the project author from a validated reference workspace and are included with their provenance records. They retain their own notices; see [assets/kiro/NOTICE.md](assets/kiro/NOTICE.md) and [assets/prompts/NOTICE.md](assets/prompts/NOTICE.md). If you redistribute them outside this project, verify the terms that apply to your copy.

## Status

Version 1.0.0 is the first public release. The release gates and remaining follow-ups are tracked in [ROADMAP.md](ROADMAP.md). Verification evidence for this repository is kept transparently rather than being replaced by a general "passed" claim.
