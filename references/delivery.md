# Generation and Acceptance Contract

## Deliverables

Version 4 supplies three layers: rules, the user-validated Kiro process and executable checking tools. Existing projects retain their inspected structure and stack; new projects currently support Java/Spring only. Use [capability coverage](capabilities.md); the directory's existence is not enough. Do not declare a project fully initialized while module adapters, discovery or executable suites remain unadapted.

- `.ai/project.json`: Baseline configuration assembled by the AI; fields are documented in the toolkit README.
- `.ai/instructions/core.md`: single authoritative global operating instructions, including working language, authorization, source handling and validation truth. Client entrypoints and README only route here.
- `.ai/instructions/workspace.md`: directory-level project introduction, repository organization, directory ownership and technology/architecture. No concrete source-file inventory or closed implementation allowlist.
- `.ai/references/project-evidence.md`: detailed sources, declared decisions and documented commands; keep them out of the workspace overview. Specific file evidence remains valid in adapters, assessment and verification, but is illustrative and must be rediscovered per task.
- Applicable baseline and topic rules; no parallel live `rules/core.md` operating source. The generic topics and language baselines are a **baseline that upgrades with the template**: narrow them from a project rule instead of rewriting them with project specifics.
- `.ai/rules/project/`: the single home for this project's binding constraints, with its generated router README. Each file needs a stable `PR-###` id and a non-empty `source` (an `ADR-###`, or inspection evidence). Optional `check` points at `.ai/checks/`. Do not create empty files to fill a directory structure.
- `.ai/checks/`: project-owned executable checks, loaded by `check` as isolated subprocesses (`node <file> --root <root>`, one JSON object on stdout). Adding a check must not require editing a generated tool.
- `.ai/intake.md`: the generated twelve-domain interview and evidence checklist; answers are recorded in `coverage.json`, evidence in `project-evidence.md`, and resulting constraints in `rules/project/`.
- `.ai/decisions.md`: the append-only decision log. Each `ADR-###` entry needs `Status:`, an ISO `Date:` and a human `Owner:`; `check` validates uniqueness and the shape, and rejects an owner named AI. The AI may draft an entry but never marks it accepted.
- Multi-repository workspace: declared in `.ai/project.json` under `workspace.repos`. Generation adds `.ai/rules/multi-repo.md`, a managed `AGENTS.md` block in every child repository, `workspaceRepos` in the registry and the child directories to the workspace `.gitignore`. Rules stay in one place: the workspace `.ai`. Templates are never copied into a child repository.
- `.ai/assessment.md`: Mode, inspection scope, evidence, answer summaries, all 12 coverage records, open questions, implementation gaps, and completeness verdict.
- `.ai/README.md`: Routes from change scenarios to all applicable rules, with authoritative sources and conflict resolution guidance.
- Selected client entrypoints: AGENTS.md and/or CLAUDE.md. For other tools, reference `.ai/README.md` through their existing entrypoint. Do not guess proprietary discovery conventions; request manual reference when integration cannot be established.
- `.ai/provenance.json`: Baseline file hashes produced by the initializer. After AI customization, this represents the baseline generation stage, not final delivery integrity.
- `.ai/registry.json` and `.ai/capability-catalog.json`: required assets, change routing, client entrypoints and every capability's included/pending/not-applicable state with reason. Profile exclusions cannot silently disappear.
- `.ai/coverage.json`: all 12 domains with status, summary, evidence and reason; kept consistent with assessment.md.
- `.ai/adapters/modules/`: one evidence-based entrypoint/write ownership/test adapter per actual configured module.
- `.ai/workflows/`, `.ai/templates/`, `.ai/skills/`: Kiro routing, maintenance/release support, report contracts and the 10 canonical reference skills, with source hashes. Specifications live in `.kiro/specs`; generation never fabricates approvals or client loading evidence.
- `.ai/prompts/` and `.ai/prompt-manifest.json`: the two writing prompts (`dev-mess` for any code that is about to be written, `func-test-mess` for functional test authoring), copied as supplied with source hashes. They are not workflow skills: they manage no stage, approve nothing and replace no gate. Unlike the Kiro entries, their client entries under `.agents/skills/` and `.claude/skills/` are model-triggered, so a tool that reads skills can fire them without being asked. A client that cannot load skills reaches the same text through the `mess-prompts` route; the instruction in `core.md` points there. `check` verifies body hashes, entry targets and that no unregistered prompt directory exists.
- `.ai/rules/java/`, `.ai/rules/git-tasks.md`, `.ai/structure-plan.md`: applicable Java standards, mandatory Git and Git/Jira task conventions, and proposed directory ownership. New projects create directory markers only, not a runnable application or dependency installation.
- `.ai/tools/`: executable asset checks, risk candidates, JUnit verification, managed sync, doctor and opt-in gates. Keep limitations and positive/negative tests alongside toolkit sources.
- `.ai/verification.json`, `.ai/scan.json`, `.ai/gates/`, `.ai/hooks/`, `.ai/ci/`: project suite adaptation, visible scan exclusions, size limit and the declared contract-library prefixes (`codeContractPrefixes`), gate policy (`config.json`: the team's commit convention and migration locations), exact exception schema, the dormant `pre-commit`, `pre-push` and `commit-msg` hooks, and inactive GitLab/GitHub templates for the server-side gate.

## Use the initializer

1. Assemble configuration from `existing.example.json`, `project.example.json` or `cloud.example.json`. New single applications use editable feature-first defaults; Cloud requires explicit service responsibilities, dependencies, data ownership and repository decisions. Do not add questionnaire records, evidence, or arbitrary fields to the strict configuration; put the full record in assessment.md.
2. For an empty existing target directory, use the real `.` module. Document planned modules and commands as planned, not as existing paths or verified commands. commands, stack, and sources may be empty with an explanation. If the target does not exist, create it at the user-specified writable location.
3. Preview with `init.mjs --config <config> --target <target>`, then use `--write`. Writing runs structural self-check, not configured business tests or deployment commands. Git is mandatory; only an explicitly selected new-project `git.initialize` may create a target-local repository. Missing Git is reported as a readiness gap otherwise.
4. Customize project facts and topics from evidence, then complete assessment.md and routing. Routine authorized new-file writes do not require repeated approval.
   Adapt each module with actual context, contracts, data/logging/test paths. Configure executable argv, fresh JUnit report directories, expected cases and discovery evidence from inspected build/test configuration. Do not parse arbitrary documentation commands into shell code. Kiro is the sole development workflow; account for client discovery and CI separately. Jira is optional; without it, use Git task and evidence records.
5. Re-run safely. Writing classifies every existing path: **generated artefacts** (client shims, Kiro readme, provenance) are refreshed in place; **managed entrypoints** are merged, so text outside the markers survives; **every other existing file that differs** (instructions, rules, registry, tools, hooks, decision log) is skipped and listed, never overwritten. Report the skipped list. Do not delete a project file to make the plan "clean". Do not run configuration containing real project paths against an empty temporary directory: path validation will fail. Use an isolated fixture configuration for baseline demonstrations, never present it as the target project result.
6. **Upgrading an already-generated project** is a different operation: `init.mjs --upgrade`. It reads `.ai/provenance.json` as the common ancestor and decides file by file. A file untouched since generation moves to the new template body; a file the project changed is kept and listed; absent files are created; client shims refresh. A hand-patched tool or a stale generated index is replaced **only after its current content is written to `.ai/upgrade/conflicts/`**, and `.ai/project.json` is migrated forward (schema, mode, workflow, Git requirement) without touching recorded decisions. Provenance records new hashes for what was written and keeps the old hash for what was kept, so drift stays visible. Never run `--write` on an old project as a shortcut: it writes the new files, skips the old ones and records a version the tree does not have.

## Write project rules

Each significant rule should identify its trigger, project constraint, source, executable check/evidence requirement, and legitimate exceptions. Distinguish implemented, pending implementation, and unverified states. Record differences between current behavior and target rules separately.

Example structure, using actual project evidence:
“When changing order writes, preserve the approved deduplication semantics. Exercise duplicate requests through API and message paths. Basis: <decision/user answer>. Current state: <evidence>. Remaining gap: <gap>.”

Never inherit the source project's service names, issue IDs, business rules, corporate UI dimensions or capacity targets by default. New Java projects may use the explicitly documented, editable local version baseline; existing projects preserve inspected versions. This baseline makes no latest-version or support-status claim.

## Acceptance

1. All 12 intake domains have a status, conclusion, and evidence or gap explanation. Any unresolved pending/conflict item means the verdict must be “draft; additional information required.”
2. Local references exist, applicable topics are reachable from entrypoints, and actual paths are distinguished from planned paths.
3. Check conflicting/duplicate rules, exposed secrets, unresolved placeholders, and source-project residue. Do not turn optional suggestions into mandatory requirements.
4. Verify command working directories, build tools, and test discovery configuration. Label unexecuted commands accordingly. A new project can fully specify required validation without a test environment, but cannot claim tests passed.
5. `--check` compares baseline files with templates and configuration only. Differences after customization are expected; do not revert customization or claim the check passed. Assess final topic content and coverage using this checklist.
6. Report generated/preserved/updated files, completeness, open items, and actual verification. Incorporate later answers incrementally into affected sections and assessment.md, preserving unrelated customization.
7. Run generated `check` for structural integrity and `check --ready` for readiness gaps. Both differ from initializer baseline comparison. Verify tool copying with a disposable fixture, including backend-only/frontend-only/headless selection. Missing selected tools or an excluded topic with no reason is a failure.
8. Tool changes need behavior tests: index versus worktree, outgoing commit history, unsafe paths, conflicting markers/hooksPath, redacted outputs, stale/zero/missing/failed/skipped reports, and exact exception matching. Report unsupported platforms/report formats and actual skips honestly.
9. Never install hooks, enable CI or execute project suites just because tools were generated. Preview modes are default; state changes require the applicable task authorization. Test fixtures may initialize disposable local repositories, never the user's repository.
10. Verify unified instructionSources and thin client blocks. On version-1/2 upgrades, preserve and consolidate old operating instructions, archive historical evidence, migrate references, then retire legacy live sources. Do not preserve scattered duplicate policy as a second editable authority.
11. Check that workspace prose stays at directory level and explicitly covers future development. A concrete-file lexical check helps detect regressions; it cannot prove the absence of a semantic closed list, so review prose. Do not move detailed evidence into the overview to satisfy missing discovery records.

## Workflow evaluation scenarios

- Empty new project: Offer the documented Java/Spring monolith defaults and editable directory plan; Cloud service boundaries require user input. Do not invent runnable commands or claim application code exists. A draft may retain pending items.
- Existing backend: Inspect build, authentication, data, and tests first. Ask only questions evidence cannot answer; do not codify every existing practice.
- Existing .ai: Preserve user rules and merge gaps and routing rather than replacing everything.
- Code/documentation conflict: Record both sources, mark conflict, and ask; do not choose the approved source yourself.
- User skips questions: Deliver a usable draft and open questions, not a completeness claim.
- Information complete: Finish project-specific topics and coverage acceptance; do not stop at configuration generation.
