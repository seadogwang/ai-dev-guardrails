# Checks and execution boundaries

Requires Node.js 18+; Git is mandatory for project readiness. No dependencies are downloaded. Generation automatically runs the read-only structural check; it does not install hooks, execute business suites or contact Jira. Kiro policy checking validates the 10 skill hashes, configured sole workflow and specification approval order; it cannot authenticate a human approval or prove AI-client loading.

| Command (`node .ai/tools/ai.mjs …`) | Behavior |
|---|---|
| `check` | Read-only registry, capability inventory, local links (file or directory), paths, coverage, exception structure, gate policy (`.ai/gates/config.json`; an unconfirmed commit convention is reported as pending), gate code compared with its recorded baseline, `.ai/rules/project/` contract, `.ai/decisions.md` entries and `.ai/checks/*.mjs`; **verifies evidence citations against the files and rule symbols against the code**; pending decisions are reported |
| `check --ready` | Also fails on pending coverage/capabilities and missing configured suites; not semantic/business acceptance |
| `review` | Runs structural and configured project checks, then a strict current-tree scan of the workspace root and each declared Git repository (plus static field/contract checks when confirmed). Emits JSON with revisions, findings and unverified scope. |
| `review [--nightly] --previous FILE` | Compare candidate fingerprints with a prior workspace-relative JSON report. Requires complete, matching repository sets. See the [audit workflow](../workflows/audit.md) for payload and database configuration. |
| `review --nightly` | Adds the mandatory messaging inventory, field registry, cross-service contract inventory and their configured verification suites. Any pending/unpaired item, missing repository, missing case, skipped case or failing test fails the review. |
| `fields [--run]` | Replays versioned DDL migrations across repositories, checks shared column types/nullability/CHECK/Java-enum consistency against `.ai/field-registry.json`, and optionally runs the DB verification suite. |
| `contracts [--run]` | Discovers `@FeignClient` consumers and `@RestController`/`@Controller` providers across repositories, checks route/method/shared-artifact-version alignment against `.ai/contract-review.json`, and optionally runs the contract suite. |
| `scan --staged` | Added index lines, not unstaged working-tree content |
| `scan --base REF` | Tracked working-tree changes against a locally resolvable commit |
| `scan --all` | Tracked and nonignored untracked text files; configured exclusions remain visible |
| `scan --commit SHA` | Additions in a specific local commit (a merge commit: its own changes, from the combined diff) |
| `scan … --strict` | Also blocks unresolved review candidates; output contains no source lines/secret values |
| `verify` | Execution plan only; returns unverified/nonzero even when configuration exists |
| `verify --run [--suite ID] [--repo DIR]` | Explicitly executes configured argv without shell interpolation (optionally filtered to one suite or repository), validates fresh JUnit testcase reports and expected cases, and reports per-repository totals. |
| `verify --run --inventory` | After a real execution, writes the observed case ids into `expectedCases` and reports the diff (added/removed). A baseline may only be written from a run; a run that observes nothing refuses to overwrite it |
| `sync [--write] [--bundle]` | Preview/update selected root and child client managed blocks; `--bundle` (or `workspace.distribute: "snapshot"`) also syncs a read-only `.ai/shared/` snapshot into each checked-out child repository; preserves content outside markers |
| `doctor` | Integrity + local hook configuration; client loading/CI/protection stay unverified |
| `scan … --repo DIR` | Scan a child repository's index or history instead of the workspace root; required when a hook runs inside a child |
| `gate status/install/uninstall [--write]` | Inspect or explicitly modify hooksPath for the workspace and every declared child repository; installs `pre-commit`, `pre-push` and `commit-msg`; no automatic installation |
| `gate pre-commit [--repo DIR]` | Commit-time gate: staged candidate scan, migration index, every `.ai/checks/*.mjs` scoped to the staged paths, and a refusal of a gate edit folded into a business change |
| `gate commit-msg [--repo DIR] <file>` | Judges the subject against the confirmed convention; enforces nothing while the policy is pending |
| `gate pre-push [--repo DIR] [--remote NAME]` | Every outgoing commit, the exceptions the change adds, then the configured build and test suites in a clean checkout of the pushed tip, inside `push.budgetMs` |
| `gate ci --base REF --head SHA` | The push gate's judgement at one revision, for a CI job; refuses to run without a base |
| `gate migrations --staged` or `--base REF [--head SHA]` | The migration check alone, on the index or on a range |
| `ship [--base REF]` | Runs every gate and the verification suites; writes a receipt bound to the commit only when all pass |
| `ship --verify FILE [--head SHA]` | Checks a receipt is intact and is for the head about to be merged |
| `ci --platform gitlab\|github [--write]` | Writes the inactive template under `.ai/ci` to the pipeline file the host reads; never overwrites |
| `… --quiet` | Suppress output on success; failures still print the full report (used by the hooks) |

Configure `.ai/verification.json` after identifying real project commands. Each suite has id, kind (`test`/`build`), cwd, executable, args, optional timeoutMs, and for tests reports (root-relative JUnit XML directories), expectedCases (`classname#name`) and discoveryEvidence. Commands in project.json remain documentation; they are never parsed as shell code or executed by initialization.

## Project checks

`.ai/checks/*.mjs` are project-owned and run by `check` in a subprocess:

```text
node .ai/checks/<name>.mjs --root <absolute project root>
```

The script exits 0 and prints one JSON object `{"findings":[{file,line,severity,message}]}` (a bare array is accepted). `severity` defaults to `error` and fails `check`; `warn` is pending and only fails `check --ready`. Non-zero exit, timeout (120 s), non-JSON output or a finding without a message fails closed. stdout/stderr are withheld because they may contain credentials.

Each finding can be waived only by an exact exception: `rule` `PROJECT-CHECK`, `object` the check path, `fingerprint` the SHA-256 of `<file>:<line>:<message>` (line `0` when absent). A waiver is reported as pending, never as a pass.

`.ai/rules/project/*.md` must carry frontmatter `id` (`PR-###`, unique) and a non-empty `source` (an `ADR-###` or inspection evidence), and be linked from `.ai/rules/project/README.md`. `.ai/decisions.md` entries must carry `Status:`, an ISO `Date:` and a human `Owner:`. `check` enforces all of this. This is what keeps project constraints traceable and routed instead of silently parked in a note.

Use exact executable paths/argv for the target OS. A native binary runs with `shell:false`. A Windows
batch wrapper (`mvn.cmd`, `npm.cmd`) cannot be started that way, so it is launched through `cmd.exe`
after being resolved on `PATH`; any argument containing `& | < > ^ " %` or a newline is refused
instead of being passed to cmd. `verify` reports `spawnable: false` with the reason in plan mode, and
`check` surfaces that as a pending item, so a broken suite is visible before `--run`.

JUnit is the implemented report adapter; configure other frameworks to produce JUnit, or add a tested report adapter. Aggregate-only XML, zero tests, stale reports, missing expected cases, failures and unapproved skips fail. Nonzero/timeout/oversized subprocess output fails; stdout/stderr are withheld to avoid leaking credentials. Report counts cannot prove discovery completeness without an actual reviewed expected-case list. No arbitrary glob expansion, report deletion, environment installation or deployment is performed.

Checks avoid symlink/junction traversal and path escapes. File scans above 1MiB report unverified/skipped and fail; patterns and report parsers are intentionally limited. This is a general-purpose starter checking suite, not a replacement for framework linters, secret scanning services, semantic security tests, browser checks or independent review.

Git scans and hook changes require the target itself to be the Git root. A nested target must not inherit/mutate its parent repository configuration. The scanner excludes generated tool implementations and configured dependency/build directories, not the entire `.ai` rule/configuration tree. Merge additions are compared with their first parent.
