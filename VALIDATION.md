# Template validation

## 1.0.0 — first public release

Date: 2026-12-15. GitHub Actions `ubuntu-latest` and `windows-latest`, Node 22. Executed: `node --test init.test.mjs runtime.test.mjs project.test.mjs`.

Result:

- Windows: 125 tests, 125 passed, 0 failed, 0 skipped.
- Ubuntu: 125 tests, 124 passed, 0 failed, 1 skipped (the Windows-only batch-wrapper test skips on non-Windows).

Release-pass fixes verified by the suite: the generated database-routine checker no longer triggers `CODE-CASE-CONVERSION`; the installed-hook regression finds Git's shell on Windows; repository-root and workspace containment compare canonical paths so 8.3 short paths and aliases are accepted; pre-commit migration checks handle an unborn HEAD; the CI workflow runs the full suite on Windows and Linux.

## 4.20.0 — field/enum classification table

Date: 2026-12-07. Windows, Node 22.22.3, Git 2.52.0.windows.1. Backup before the first edit: the archived 4.19.3 snapshot, 105 files, verified byte-identical.

```powershell
npm test
```

Result: **106 executed, 106 passed, 0 failed, 0 skipped**.

- The generated Kiro spec rule carries the table markers and all four classifications (`固定枚举`, `数据库配置`, `外部定义`, `非编码字段`), the pending-row blocker, the design/completion rules and the code-first prohibition.
- NORM carries the classification rule for every new field/enum value; the field-trace workflow feeds its writer/reader and round-trip results back into the row.
- The validation project's 4.19.3 → 4.20.0 upgrade: 3 replaced, 22 kept, 0 conflicts; the spec rule remains a kept file and was merged manually; `check` is ok=true, 0 errors.

## 4.17.0 — the two contract constraints the template still lacked

Date: 2026-12-05. Windows, Node 22.22.3, Git 2.52.0.windows.1. Backup before the first edit: the archived 4.16.1 snapshot, 102 files, verified byte-identical.

```powershell
npm test
```

Result: **105 executed, 105 passed, 0 failed, 0 skipped**.

- Two topics are generated and routed: `cross-service-contract` from the contracts domain and `sql-functions-triggers` from the data domain; NORM links to both. The template now has 19 topics.
- Tests assert registry assets and routes, both router-table rows, the NORM cross-links, and the absence of project names and issue ids in the new bodies.
- A frontend-only fixture (no backend profile) proves the NORM link to the absent SQL topic is an excluded capability, not a broken link: `check` reads the reason from the registry instead of failing.

## 4.16.1 — two check defects, found by migrating real governance records

Date: 2026-12-05. Windows, Node 22.22.3, Git 2.52.0.windows.1. Subject: a real validation project, whose six 3.0.0 project rules and twelve coverage records were brought to the 4.x contract without rewriting a rule sentence.

```powershell
npm test
```

Result: **__TESTS__ executed, __TESTS__ passed, 0 failed, 0 skipped** (4.16.0: 103).

### What the migration did, and how "no sentence changed" was verified

- 13 recorded decisions became ADR-001…013 in `.ai/decisions.md`, each `Decision:` line copied verbatim, owner the repository's Git author, date the recorded session date.
- Six rules gained `id`/`domain`/`source` frontmatter citing those ADRs; the router table links all of them.
- One combined rule (`security-contracts-messaging`) was split into `identity.md` and `contracts.md` plus the remaining `security` file. The split was verified mechanically: **every non-heading line of the original had to appear in exactly one output**, and the script aborted otherwise. It reported zero lost or duplicated lines.
- Two domains whose constraints live elsewhere (`purpose` → workspace/assessment, `governance` → core.md/decisions) got attribution-only rules that add no constraint text.
- Twelve coverage records gained `rules` lists; every settled domain gained a `path:line "quote"` citation, and each quote was checked against the cited line before writing.
- Four adapter links named files that no longer existed; they now point at the current implementation files. The sentence recording the removal is new text and says exactly that.
- `.kiro/specs/example-spec/spec.json` added with all stage flags false — the directory's own README calls it an unapproved draft.

### check, before and after

| | Errors | Notes |
|---|---|---|
| After the upgrade, before this migration | 23 | 6 rules, 12 coverage records, 4 stale links, 1 spec |
| After the migration, before 4.16.1 | 5 | 4 domains unlinked, `example-models` without metadata |
| After 4.16.1 | **0** | 17 pending, each naming a decision or inspection the owner owes |

`check --ready` stays false. That is the honest state: the pending items include four coverage conclusions still marked pending, module adaptation, the unconfirmed commit convention, the `legacy_amount` concept question, and where `example-models` belongs.

### The two defects, measured

- The symbol corpus stopped at exactly 48 MB after 359 files. Four identifiers were each reported as absent while a search found them in the repository. All four pass after the per-file lookup.
- `legacy_amount` is genuinely absent, and the rule that names it is forbidding it. It is now a pending question rather than an error, which is the most the tool can honestly say.
- `.kiro/specs/example-models` contains four `.pict` files and no `.md`; three tracked files reference it. With the new rule it is pending, not an error, and moving it stays the owner's call.

### Not changed

The project's four pending coverage conclusions, its module adapters, its `verification.json` suite that still names a deleted vendored toolkit copy (reported earlier), and the placement of `example-models`. No rule sentence was rewritten; the split moved sections, it did not edit them.

## 4.16.0 — upgrading a project that was generated before

Date: 2026-12-05. Windows, Node 22.22.3, Git 2.52.0.windows.1. The subject was a real validation project, generated with template 3.0.0, its `.ai` (109 files) fully committed, 177 unrelated working-tree changes present and untouched.

```powershell
npm test
```

Result: **103 executed, 103 passed, 0 failed, 0 skipped** (4.15.0: 98). The new cases cover: refusal without a baseline, the three-way classification, the configuration migration, `check` ignoring recovery copies, and the empty-migration-gate warning.

### Why a plain `--write` was refused

Measured before writing anything, on the real project:

| Plain `--write` outcome | Files |
|---|---|
| Written as new | 39 |
| Skipped despite differing (incl. `ai.mjs`, `scan.mjs`, `gate.mjs`, `check.mjs`, both hooks) | 39 |
| Provenance would record | 4.15.0 hashes for a tree holding 3.0.0 content |

The baseline made the correct classification possible: of the 62 files 3.0.0 recorded, 37 were still byte-identical (safe to replace), 23 had been changed by the project (must not be replaced blind), 2 were the alternative-workflow skills 4.x refuses and the project had already removed.

### The upgrade, as it ran

| Outcome | Count |
|---|---|
| Replaced (untouched since generation, or a template-owned/index file) | 19 |
| Kept byte for byte (project content) | 20 |
| Created | 39 |
| Client shims refreshed | 33 |
| Local edits preserved under `.ai/upgrade/conflicts/` | 4 (`ai.mjs`, `registry.json`, `capability-catalog.json`, `.ai/README.md`) |
| Deleted | 0 |
| Source files touched | 0 |

`project.json` migrated to schemaVersion 2 / `mode: existing` / `workflow: kiro` / `git.required: true`, preserving 13 recorded decisions, 5 commands and 10 modules. Re-running the upgrade reports nothing to do.

### Evidence the gate works on the upgraded project

- `scan --staged`: runs (nothing staged).
- `gate status`: `repository: true`, hooks **not installed** — installation remains a separate, deliberate step.
- Migration gate, after correcting `migrations.paths` to `database-migrations/src/main/resources/db/migration`: **177 tracked files compared against 177 published, 0 findings** — the counts are the positive evidence, not the empty result. 21 further migrations exist on disk but are untracked; the gate compares Git trees, so they are not silently included (and will be judged when committed).

### Two defects in this release, found by the real run

1. `.ai/upgrade/conflicts/` was read as project documentation by `check`, producing **65 false broken-link errors** (`check` walks every `.md` under `.ai/`). Fixed: the recovery directory is excluded.
2. The generated `gates/config.json` named a single-module migration path that does not exist here, so the migration gate was green while comparing nothing. Fixed both ways: the project's policy now names the real directory, and `check` raises a pending line when no configured path exists but a `db/migration` directory does.

### Left red on purpose

`check` still reports the project's 3.0.0 governance records, which are the owner's to decide, not the tool's to invent: 6 project rules without `id`/`source`/`domain` frontmatter, 12 coverage records without `rules` (and confirmed records without a `file:line` evidence citation), 4 adapter links to source files that no longer exist, and a `.kiro/specs/example-spec/` directory without `spec.json`. Also reported, not changed: `.ai/verification.json` runs a suite over a vendored toolkit copy deleted from the working tree — that suite cannot start, and repointing it is a project decision.

## 4.15.0 — code-value normalisation

Date: 2026-12-04. Windows, Node 22.22.3, Git 2.52.0.windows.1. Disposable generations, isolated temporary repositories, real installed hooks. Source material: a governance package supplied by the user (Kiro remediation pack for code normalisation, 7 files). Backup of 4.14.1 taken and verified byte-identical before the first edit.

```powershell
npm test
```

Result: **98 executed, 98 passed, 0 failed, 0 skipped** (4.14.1: 92). The 6 new cases are the code-normalisation block in `runtime.test.mjs` plus one generation case in `init.test.mjs`.

### The three tiers, through a real installed pre-commit hook

Each refusal below is asserted on the rule named in the hook's own report, never on the exit code, and the run ends with a change that is expected to pass.

| Probe (real `git commit`, hooks installed) | Result |
|---|---|
| `s.toUpperCase()` in production code | refused; report names `CODE-CASE-CONVERSION` and the file |
| the same line, after a reviewer registers an exact exception with a reason | commits; the finding is `approved-exception` |
| the exception file committed together with the code | refused by `GATE-CHANGE` (gate files travel alone) |
| `CREATE TRIGGER …` in a migration | refused; report names `CODE-DB-ROUTINE` |
| `lower(code)` in a mapper | commits; the line is in the report and its advice says it does not stop the commit |
| a clean business change (expected to pass) | commits; history is the 5 commits the probe intended |

15 of 15 probe assertions passed. A self-approved or reason-less exception for a case conversion is refused by the exception validator, as for every rule; an AI cannot be the approver.

### What the unit tests pin

Each rule's shape and strength; test paths skipped; the declared contract library is the one place a conversion is not reported, and the prefix is a directory boundary (`contract/` does not cover `contracts-legacy/`); a malformed `codeContractPrefixes` is refused rather than read as "not declared"; documentation quoting a bad pattern is not a violation; an `info` finding is reported in every mode and never decides `ok`; a secret and a database routine on the same line are both reported.

### A defect found while validating, not introduced by this release

With **no commit yet** (a freshly generated project, hooks installed, files staged), `gate pre-commit` exits 2 with `Git operation failed` and no detail: `runtime/migrations.mjs` reads the tree at `HEAD`, which does not exist. Verified as pre-existing: the 4.14.1 backup fails identically. Consequence: a new project cannot make its first commit with hooks installed, and the message does not say why. **Not fixed here** — it is outside what was asked for, and it changes gate behaviour; the probe works around it with an empty root commit. `lib.mjs`'s `git()` also discards stderr when it throws, which is why the cause is invisible.

### Two of this release's own mistakes, caught

- A test asserted that a scanner change had previously suppressed a secret on a shared line. An A/B run against the old code passed **either way** — secret rules run before code rules, so the difference was never observable. The causal claim was false; the test now asserts only what is observable, and the defensive flag fix is recorded as such rather than as a fixed bug.
- The first mapping of the user's three strengths onto the gate's two severities would have made "warn only" stop every commit, because the hooks run `--strict`. That is why `info` exists.

### Not done, not claimed

- The rules are line-based. Multi-line SQL, dynamically assembled queries and conversion helpers behind a project wrapper are not seen — the same limitation the source package states for its own checker.
- No real project was regenerated with 4.15.0; no AI client was used.
- The source package's Python checker and Kiro `PostFileSave` hook were not ported (see CHANGELOG).

## 4.14.1 — the output rule, in both prompts

Date: 2026-12-03. Same environment as 4.14.0. Backup of 4.14.0 taken and verified before the first edit.

```powershell
npm test
```

Result: **92 executed, 92 passed, 0 failed, 0 skipped** (4.14.0: 92 — no new test case; the existing prompt test gained its assertions). The added assertions were run first and failed for the intended reason (`.agents/skills dev-mess entry description carries the output rule`), then passed after the edit.

### What a generated project now contains

Default `project.example.json`, 144 files as in 4.14.0. The rule sentence, counted in a real generated project:

| File | Occurrences of the exact sentence |
|---|---|
| `.ai/prompts/dev-mess/SKILL.md` | 2 (description, body) |
| `.ai/prompts/func-test-mess/SKILL.md` | 2 (description, body) |
| each of the four client entries | 1 (description) |

`check` on that project: `ok=true`, no errors — so the regenerated manifest hashes match the edited bodies.

### Not measured

Whether an agent given the revised prompt actually keeps its critique out of the reply. This release verifies the instruction is present, exact and internally consistent; its effect on output is the same untested property as in 4.14.0.

## 4.14.0 — the two writing prompts, distributed

Date: 2026-12-03. Windows, Node 22.22.3, Git 2.52.0.windows.1. Disposable generations and isolated temporary directories only. No real project was regenerated with 4.14.0; no AI client was used to confirm that an entry actually fires, and none is claimed.

```powershell
npm test
```

Result: **92 executed, 92 passed, 0 failed, 0 skipped** (4.13.0: 90). The 2 new cases are in `project.test.mjs`.

### Before and after

The gap was measured against the only reference available, the author's own machine: the two prompts existed as a machine-level global instruction file, so any project generated by this template on any other machine received nothing. 4.14.0 changes what a generated project contains, verified file by file against the previous template version, with the default `project.example.json`:

| Generated project | 4.13.0 | 4.14.0 |
|---|---|---|
| Files | 137 | 144 |
| Writing prompts with a hash manifest | none | 2 bodies + `prompt-manifest.json` |
| Client entries for them (`.agents/skills/`, `.claude/skills/`) | none | 4, model-triggered |
| Files removed | — | 0 |
| Common files that differ | — | 6, each an intended change (README navigation, `core.md` instruction, registry, capability catalog, provenance, `policy.mjs`) |

The 4.13.0 figure corrects the 136 recorded for 4.12.0 — the recorded count was not updated for 4.13.0.

### Tamper detection, through the generated `check`

Each probe edits one thing in a real generated project and runs `node .ai/tools/ai.mjs check`. A refusal is evidence only when it names the intended reason, so each line below is the error text, not an exit code.

| Probe | `check` reports |
|---|---|
| Append one line to the `func-test-mess` body | `prompt func-test-mess: Prompt source changed: func-test-mess` |
| Add `.ai/prompts/rogue-prompt/` | `Unregistered prompt: rogue-prompt` (and the body error from the previous probe, still present) |
| Add `disable-model-invocation: true` to the `.claude` entry of `dev-mess` | `prompt entry claude dev-mess: Prompt entry must stay model-triggerable: claude dev-mess` |
| Restore body and entry (expected to pass) | `ok=true`, no errors |
| Restored project, `scan --all --strict` | exit 0 |
| Restored project, `gate pre-commit` and the `pre-commit` hook | exit 0, no output |

One probe is absent on purpose: switching the prompt entries to explicit invocation is what the *Claude* client reads, and a non-Claude client may ignore that frontmatter line entirely. The check exists to keep the entry honest in clients that honour it; it cannot make a client fire a skill it does not load.

### The 4.13.0 rollback point, reconstructed

4.13.0 had no backup before this release's edits began. It was rebuilt in a copy by reversing each 4.14.0 edit against unique text anchors, and verified two independent ways:

- structurally: the rebuilt tree differs from the 4.12.0 backup by exactly the recorded 4.13.0 change set — 18 modified, 1 added (`runtime/pushverify.mjs`), 0 removed, 97 files;
- behaviourally: `npm test` on the rebuilt tree gives **90 executed, 90 passed, 0 failed**.

Archived as the 4.13.0 snapshot.

The structural check alone was not sufficient. The first reconstruction contained two revert errors in `init.mjs` that left it syntactically invalid, and the structural comparison passed both times, because it only answers "which files differ", never "is their content right". The behaviour check caught them.

### Caught during this release, fixed

- An Edit whose replacement omitted the line that generates `.ai/kiro-manifest.json`: every generated project would have failed `check`. Found because the new test's failure list carried a `Kiro manifest: ENOENT` error that should not have existed; not by counting failures.
- A formatting Edit that joined two statements onto one line — legal syntax, not the file's style. Found by reading the line, not by a syntax check.
- Two revert errors in the reconstruction script itself (a dropped colon and a stray closing parenthesis in `init.mjs`), caught as described above.

### Not done, not claimed

- The prompts' *effect* on an agent's output is unmeasured. The release proves they are present, intact and triggerable; whether an agent follows them better with the prompt than without was not tested, and the writing-skills reference recommends pressure-testing discipline text before trusting it. The prompt bodies are the user's own text and were not re-authored here, so that test is theirs to run.
- Client loading is unverified. Entries exist and are well-formed; whether a specific tool lists and fires them is reported separately by adoption, as for the Kiro skills.
- Only `.agents/` and `.claude/` entries are generated. A tool with a different skills directory reaches the same text through `.ai/README.md` and `core.md`, or needs its entry path added.

## 4.13.0 — the push proves something, and the gate protects itself

Date: 2026-11-28. Windows, Node 22.22.3, Git 2.52.0.windows.1. Disposable generations, isolated temporary Git repositories, and one real `git push` into a local bare repository. No real project was regenerated; no real GitLab or GitHub runner was available.

```powershell
npm test
```

Result: **90 executed, 90 passed, 0 failed, 0 skipped** (4.12.0: 84). The 6 new cases are the last 6 in `runtime.test.mjs`.

### The four gaps, before and after

Each was measured through the real hooks before the change and replayed the same way after.

| Probe | 4.12.0 | 4.13.0 |
|---|---|---|
| Push with no test suite configured | passed; report silent about it | new project: **push refused**, `VERIFY No verification suites are configured … This project requires verification suites` · existing project: passes with the same `VERIFY` line |
| Code that fails its suite; working copy already "fixed", not committed | `pre-push` passed | **`git push` refused**, remote unchanged, `VERIFY unit: … failed` |
| Same, then really fixed and pushed | — | **`git push` accepted**, remote advanced, `VERIFY unit passed: 1 executed, 0 failed`, no leftover worktree |
| Gate edit (`one rule deleted from scan.mjs`) + private key, one commit | key committed; `check` `ok`, silent | **`git commit` refused**: `GATE-CHANGE .ai/tools/scan.mjs — This commit changes 1 gate file(s) and 1 other file(s)`; the same key commit alone is still caught by the unchanged scanner |
| Blocked migration edit + self-written exception in the same commit | passed | the exception is `EXCEPTION-ADDED … approved by lead` in the push report; `check` is unchanged in that it cannot know whether "lead" approved |
| `check` after deleting a rule from the scanner | `ok`, silent | `ok`, with `Gate code differs from the generated baseline: .ai/tools/scan.mjs` |

### Time

| Step | Measured |
|---|---|
| `pre-commit`, one staged file | ~0.7 s (unchanged) |
| `pre-push`, no suites | ~1.1 s (unchanged) |
| Budget enforcement (measured independently) | two suites, the first wanting 8 s, a budget of 1500 ms: the run returned after **1725 ms** of wall clock (1527 ms reported); the first suite was stopped and reported `exceeded its time limit of 1499 ms`, the second `budget of 1500 ms is exhausted; this suite was not started`. With a 60 s budget the same two suites both passed in 8354 ms, nothing truncated |

### What each new test proves

| Test | Proves |
|---|---|
| a push runs the configured suites against the pushed commit… | a failing suite on the pushed commit stops the push although the working copy passes; a passing one is reported with its counts; a static refusal does not start the suites and says so; no worktree is left behind |
| with no suites configured a push is stopped… | existing project: reported, not stopped · with `push.requireSuites: true`: stopped · a new project is generated with it `true` |
| the push time budget is honoured… | a suite that does not fit is not started and fails the run; the run returns when the budget is spent; a nonsensical budget is refused |
| a commit that edits the gate together with something else… | refused; an exception cannot waive it; committed alone it passes; deleting a gate file counts as changing the gate |
| the push gate finds a gate edit folded into any commit… | found wherever it sits in the range; the offending commit is named; `gate ci` shares the judgement; an exception added by the change is listed with rule, object and approver; a range that predates it lists nothing |
| check reports gate code that no longer matches… | a fresh project is at its baseline; filling in policy is not drift; an edit to the gate's code is named file by file; a missing gate file is reported by the asset check instead; a project without provenance is not compared |

### A false confirmation, recorded because it is the kind that matters

The first end-to-end run looked like a complete success: steps 1, 2 and 3 were all refused, exactly as intended. Step 4 — the push that should have passed — was refused too. The cause was the script: it pointed the suite at `suite.cjs` in its own temporary directory and never copied the file there. Every "suite failed" in that run, the two that looked like correct refusals included, was the suite failing to start. Fixed, the run produced the table above, and step 4 passed. A refusal is only evidence when it is for the stated reason; two unit tests that cover the same path had passed all along, and that disagreement was what made the script worth distrusting.

### Generated output

New project 136 → 137 files (`.ai/tools/pushverify.mjs`). Nothing removed. `.ai/gates/config.json` gains a `push` section: `{ "budgetMs": 300000, "requireSuites": true }` for a new project, `requireSuites: false` for an existing one. `.ai/provenance.json` already recorded a hash for every gate file; nothing in the generated layout changed otherwise.

### Boundaries

- **`gate ci` does not run the suites.** The CI templates run the static gate, which now includes `GATE-CHANGE`. Running build and tests on the server needs a job with the project's toolchain; that is project-specific and is not generated.
- **A push that names several branches verifies the last tip only.** Each tip's commits are all reviewed statically; one throwaway checkout is made.
- **The checkout is made with `git worktree`** and needs a writable repository. If it cannot be created the push is refused with the reason, never passed.
- **Suites run with the pushed revision's `.ai/verification.json`**, but tools, hooks and policy come from the working copy. A working-copy edit to those is what `check`'s baseline comparison and `GATE-CHANGE` are for; the push gate itself does not detect it.
- **`requireSuites` is a project-mode default, not a judgement about the code.** An existing project can switch it on; a new project can switch it off. The latter is a decision to record, not a setting to flip quietly.
- The CI templates remain unverified on a real runner. No real project was regenerated with 4.13.0.

## 4.12.0 — gates that catch what they claim to

Date: 2026-11-28. Windows, Node 22.22.3, Git 2.52.0.windows.1. Disposable generations and isolated temporary Git repositories only; no real project was regenerated, and no real GitLab or GitHub runner was available.

```powershell
npm test
```

Result: **84 executed, 84 passed, 0 failed, 0 skipped** (4.11.0: 69). The 15 new cases are the last 15 in `runtime.test.mjs`.

### The measurement that motivated the release

Same procedure before and after: default `project.example.json`, `init --write`, `gate install --write`, the sample files added, then a real `git commit` through the installed hook.

| Sample | 4.11.0 | 4.12.0 |
|---|---|---|
| Unquoted `password=` in `.properties` ×2 | not reported | `SECRET-CONFIG-VALUE` |
| Unquoted `password:` / `secret:` in `.yml` | not reported | `SECRET-CONFIG-VALUE` |
| JDBC URL `user:password@host` | not reported | `SECRET-URL-CREDENTIAL` |
| GitHub / GitLab / Stripe token formats in Java | not reported | `SECRET-TOKEN` ×3 |
| AWS secret key in `deploy.sh` | not reported | `SECRET-CONFIG-VALUE` |
| JWT in a string literal | not reported | `TOKEN-JWT` (review) |
| Quoted `password: "…"` in markdown (control) | `SECRET` | `SECRET-ASSIGNMENT` |
| 3 MiB jar, `dump.rdb`, `application.pid` | committed | `LARGE-FILE` + `ARTIFACT-FILE` ×2 |
| `@Disabled` test, `assertTrue(true)` | not reported | `TEST-DISABLED`, `TEST-EMPTY` |
| Blocked output | `{"findings": 3}` | 18 summary lines, each with `file:line — rule — message` |
| Credential value present in the report | n/a | no |

Count of realistic credential lines caught: **1 of 12 → 11 of 12**. The twelfth is the JWT, which is `review` by design. One sample line is worth stating: `spring.redis.password=Redis#2024` is not reported, because in a properties file `#` starts a comment, so the value Git stores really is `Redis` (five characters, below the six-character floor). That is correct behaviour, not a miss.

For comparison, the same lines were run through the reference workspace's team gate, which catches 7 of the 12: it does not recognise token formats in source files.

### What each new test proves

| Test | Proves |
|---|---|
| secret rules name the shape… | 12 shapes caught, 24 benign forms and ordinary code silent, value never echoed |
| test-weakening patterns… | `@Disabled`, `.only(`, `.skip(`, tautologies flagged in test paths only |
| byte-order mark… | reported for source/config, not for markdown or PowerShell, not for an untouched first line |
| private, artifact, ignored, oversized… | `.env.production` blocking, `.env.example` silent, `git add -f` reported, a tracked file later ignored not re-reported |
| commit message convention… | pending does not block; confirmed enforces type, length, ticket; merges reverts and comments exempt; bad policy fails closed |
| push gate judges each subject… | an amended head passes; the unamended one does not |
| new branch pushes its whole history… | merge commit scanned by its own additions; a follow-up commit caught |
| published migrations… | modified, duplicate (`V3`/`V3.0`), out-of-order, bad name, executable bit, deleted; `R__` allowed; `outOfOrder` honoured |
| server-side gate… | same judgement as push; refuses without a base; zero base reported as skipped |
| CI template is adopted… | preview writes nothing; `--write` creates; an existing pipeline is never overwritten |
| delivery receipt… | no suites → refused; dirty tree → refused; secret → refused; success binds head, tree, counts, report hashes; verify accepts this head and rejects another; an edited receipt fails its digest |
| installed hooks run through a real git commit and push | `git commit` → `.ai/hooks/pre-commit` → CLI; fixed value passes silently; `commit-msg` enforced once confirmed; a `--no-verify` history is caught at push |
| synthetic test material… | not synthetic → refused; synthetic outside a test path → refused; synthetic under a test path → that exact line waived, production line not |
| generated project passes its own strict gates | existing and new mode: `scan --all --strict` clean, `pre-commit` clean, `check` clean, all new files and capabilities present |

### Regressions the new tests caught during this release

All four were of the silent-pass kind and would have shipped as "working" gates.

| Defect | Symptom the test exposed | Fix |
|---|---|---|
| Diff parser treated a hunk header carrying its section name as a content line | a benign added line reported `LOG-PRINT` at line 1 | header regex no longer anchored at end of line; file header lines skipped explicitly |
| New-branch push narrowed to the fork point *of the branch being pushed* | range empty, zero commits inspected | the range is narrowed only when the pushed branch is not the default branch |
| `GIT_CONFIG_GLOBAL=os.devNull` on Windows: Git cannot open `\\.\nul`, and the failure was read as "nothing ignored" | `IGNORED-FILE` never fired | literal `/dev/null` (understood on every platform); a Git failure now raises |
| Migration index never compared with HEAD | modified or deleted published migration passed | index mode compares against the HEAD tree |

Also tightened while writing the tests: a migration carrying the executable bit is reported (it was accepted as a regular file).

### Generated output

127 → 136 files for a default project. The nine additions: `.ai/hooks/commit-msg`, `.ai/gates/config.json`, `.ai/ci/gitlab.yml`, `.ai/ci/github.yml`, `.ai/tools/{history,migrations,review,ship,ci}.mjs`. Nothing removed. All ten CRLF files normalised to LF; `.gitattributes` added so the byte-for-byte baseline comparison and the Kiro hashes are stable across `core.autocrlf` settings. No file has mixed line endings.

### Boundaries

- **The CI templates have not run on a real runner.** They generate, are adopted with `--write`, and the command they invoke (`gate ci`) is exercised locally. The YAML itself, the `node:22-alpine` image, `GIT_DEPTH: 0` behaviour and the host-side required-check setting are unverified. Both assume a default branch named `main`.
- The receipt is local evidence. The digest detects an edit; it is not a signature, and anyone who can write the file can produce one.
- The scanner is single-line regular expressions. A secret split across lines, assembled at runtime, or in a format not listed is not recognised. An empty result is not compliance.
- `gate ci` reviews merge commits by their own changes (combined diff), so a back-merge no longer re-reports content the target already holds; lines that exist only as a conflict resolution are the one case this does not read.
- On Windows with Git for Windows a CRLF hook still executed in the one reproduction attempted; the `.gitattributes` rule is there for other platforms and for the byte comparison, not because a Windows failure was observed.
- The migration defaults are Flyway's (`V<n>__`, `R__` repeatable, increasing versions). Another scheme sets `migrations.versioned` and `allowUnversioned` in `.ai/gates/config.json`.
- No real project was regenerated with 4.12.0. A project generated by an earlier version keeps its own copy of `.ai/tools` and does not receive these changes until it is re-initialised by hand.

## 4.11.0 — probing the declared tools

Date: 2026-11-20. Windows, three fresh generations, no real project re-run.

`init --write` on a fresh target printed, with exit code 0:

```
Tool prerequisites (nothing is installed by generation):
  [ok] node (required, build) v22.22.3
  [ok] maven (required, build) Apache Maven 3.9.6 (bc0240f3c744dd6b6ec2920b3cd08dcc295161ae)
  [ok] pict (optional, combination) Pairwise Independent Combinatorial Testing
  [ok] playwright (optional, ui) Version 1.58.0
  [missing] pandoc (optional, requirement)
  [ok] python (optional, requirement) Python 3.14.2

  install pandoc: https://pandoc.org/installing.html
```

`doctor` on the same generation reported `tools.ok: true` and `missingRequired: []`, with the same six statuses. Generated asset count rose to 127 (`.ai/tooling.json`, `.ai/tools/tooling.mjs`).

Required-missing path, verified by injecting a tool that cannot exist:

| Signal | Observed |
|---|---|
| top-level `ok` | `true` — an environment gap does not fail the repository |
| `pending` entry | `Tool ghosttool: required by the declared stack but not available on this machine` |
| `tools.ok` | `false` |
| `tools.missingRequired` | `["ghosttool"]` |
| process exit code | `0` |

PICT calibration, because it has no version flag: `pict -V` and `pict /V` both print `Input Error: Couldn't open file` and exit 4; bare `pict` prints usage and exits 3. The catalog therefore declares `okExit: [0, 3]` and probes with no arguments. A naive exit-0 rule reports a working PICT as broken.

One transient false negative was observed and is why the retry exists: the first generation reported `playwright` as `unprobeable`, and two consecutive runs immediately afterwards reported `available` (`Version 1.58.0`). Direct `spawnSync` of the same binary in a separate process always returned status 0.

Boundaries:

- A probe proves the command starts and exits with a declared code. It does not prove the browser *binaries* are downloaded (`npx playwright install` is a separate step), that a PICT build supports the feature you need, or that a toolchain can compile the project.
- The probe executes whatever `.ai/tooling.json` names. That file is generated and reviewable, and is as trusted as `verification.json`; treat edits to it as code.
- A project can declare a manifest that omits its own tools, or mark everything optional, and nothing complains. The `required` flags come from the declared stack, not from what the suites actually invoke — a UI suite configured while Playwright is marked optional still passes `doctor`.
- `check` does not probe, deliberately: it runs in the pre-commit gate and must stay fast. The only reminders are `init --write` and an explicit `doctor`, so a tool uninstalled later goes unnoticed until something fails.
- Reported versions are the first non-empty line of the probe output, truncated to 80 characters. They are informational and not parsed or compared against any minimum.

## 4.10.0 — test design as a checked artifact

Date: 2026-11-20. Windows, Node built-in test runner, one fresh disposable generation, no real project re-run.

```powershell
npm test
```

Result: **68 executed, 68 passed, 0 failed, 0 skipped**. `init.test.mjs` alone: 15 passed.

Fresh generation into an empty directory: **125 files** (the 4 new: `.ai/test-design.md`, `.ai/rules/topics/test-design.md`, `.ai/workflows/test-design.md`, `.ai/references/tooling.md`), self-check `ok: true`, `errors: []`, with only the two expected external adoptions pending.

Wiring verified in the generated `.ai/README.md`: the router row for `validation` now lists both topics, and `test-design` appears in both the rules list and the workflow list, with `references/tooling.md` linked from the project-specific paragraph.

The new check was exercised on the generated project by editing the skeleton:

| Skeleton state | `check` result |
|---|---|
| untouched, `Status: pending` | `ok: true` — a skeleton claims nothing |
| `Status: complete`, no citation anywhere | `ok: false` — `Test design declares completion without a single file:line citation` |
| `Status: complete` + `src/main/java/GhostService.java:99 "phantom"` | `ok: false` — `Citation path does not exist: src/main/java/GhostService.java (.ai/test-design.md)` |

Wiring verified in the generated `.ai/README.md`: the router row for `validation` now lists both topics, and `test-design` appears in both the rules list and the workflow list.

Boundaries — what the check does **not** prove:

- A citation proves the line exists and contains the quote. It does not prove the case is the right case, that the expected outcome is correct, or that the rule was interpreted as intended.
- "Every claimed existing coverage must cite the test file and line" and "a coverage gap must name the search that proved it" are **documented requirements, not enforced ones**. Only citation resolution is mechanical. A design that omits its coverage table entirely still passes.
- A design derived by reading source inherits every defect in that source. The open-questions section exists for exactly this, and nothing forces it to be answered honestly.
- The requirement baseline is prose. `check` does not verify that the original requirement was consulted, so a design can declare a source `binding` having never opened it, and can mark every rule `inferred` while a spec sits one directory away.
- Gap classes are prose. Nothing checks that `spec-narrowed` is the right label rather than `implementation-drift`; a mis-routed gap sends the fix to the wrong owner and passes the check.
- Prototype paths are cited as bare paths and are **deliberately not validated**, because the skeleton ships an example path that would otherwise fail every completed design. A fabricated prototype reference is therefore currently undetectable — reading the image or opening the file remains the only way to confirm it exists.
- Tool availability is documented, never probed. `check` does not run `pict --version` or launch a browser; a design can name Playwright as available on a machine that has never installed it. Only a suite that actually runs produces contrary evidence.
- Layer allocation and pairwise-reduction limits are guidance. No check can tell whether a matrix was genuinely reduced or simply not written.

## 4.9.0 — evidence citations and symbol grounding

Date: 2026-11-11. Windows, Node built-in test runner, disposable fixtures, and a real project.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **68 executed, 68 passed, 0 failed, 0 skipped**. New cases: a citation to a missing path fails; a citation past the last line fails with the real line count; a quote that is not on the cited line fails; a correct citation with a quote passes; a dotfile citation is recognised; and a rule naming a symbol absent from the repository is rejected while a rule naming a real symbol passes.

Reproduced on the validation project before and after:

| Fabrication attempt | Before 4.9.0 | After 4.9.0 |
|---|---|---|
| `src/main/java/com/nowhere/Ghost.java:999 我编的` | silently accepted | `Citation path does not exist: src/main/java/com/nowhere/Ghost.java (coverage identity)` |
| real file, line 9999 | silently accepted | `Citation line out of range: ...ExampleService.java:9999 (file has 120 lines)` |
| prose evidence, no line | accepted | `Coverage <id>: confirmed but no evidence entry cites a file:line` (all 10 domains flagged) |

The ten confirmed domains were then re-cited from files in the validation project; each citation was checked against the quoted line.
After that the project is back to exactly the 2 genuine ledger errors.

False-positive calibration on the same project: 2103 files indexed (26 MB), 13 backticked symbols in five rules, one apparent miss (`V1_x__`, a naming pattern excluded by the filter), zero misses for CamelCase and snake_case.

Boundaries: this raises the cost of fabrication, it does not prove the author read carefully. A citation proves the line exists and says what is quoted; it does not prove the quoted line supports the rule. Spot-checking remains the only thing that catches a plausible-but-wrong rule.

## 4.8.0 — case inventory baseline

Date: 2026-11-10. Windows, Node built-in test runner, disposable fixtures, and a real Maven project.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **66 executed, 66 passed, 0 failed, 0 skipped**. New case: `--inventory` without `--run` is refused; a real run writes both observed cases and reports `addedCount`; a later run that emits only one of the two baseline cases fails with `missing: ['C#b']`; and a run that observes nothing refuses to overwrite the existing baseline.

Measured on the validation project (912 cases):

| Step | Result |
|---|---|
| `verify --run --inventory` | 2.7 min, wrote **912** `expectedCases`, `before=0 after=912 added=912 removed=0` |
| `verify --run` afterwards | 912 tests, 912 executed, **missing: 0**, 186 failures |
| Interpretation | the baseline is complete and validates; the suite is red because 186 tests genuinely fail |

Boundaries: the inventory proves those case ids were observed in the report files. It does not prove the assertions are meaningful, and a case that stops running is detected only once the baseline is refreshed — refreshing it is a reviewed act, not an automatic side effect.

## 4.7.0 — the test evidence chain runs on a real project

Date: 2026-11-10. Windows, Node built-in test runner, disposable fixtures, and a real Maven project.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **65 executed, 65 passed, 0 failed, 0 skipped**. New cases: a `.cmd` wrapper is resolved, launched and produces fresh JUnit evidence; an argument containing `&` is refused; a missing executable is reported as `spawnable: false` and surfaces in `check`; a surefire `name=""` case is counted as failed; and one unparseable report no longer hides the others.

Measured on the validation project (395 Java files) end to end:

| Step | Result |
|---|---|
| `mvn` resolution | `mvn.cmd`, launcher `batch`, `spawnable: true` |
| `verify --run` | 2.8 min, exit 1, **115/115 reports parsed**, 912 tests, 912 executed, **186 failures/errors** |
| Cross-check against Maven | Maven reported `Tests run: 912, Failures: 2, Errors: 184` — 2 + 184 = 186, exact match |

Two defects were found only by running it for real:

1. `where mvn` returns the extension-less Git-Bash script first; spawning it with `shell:false` would have failed. Fixed by ranking candidates by extension.
2. Maven's failure summary exceeded the 1 MiB capture limit, killing the build early so most reports were classified stale. Fixed by never capturing output.

The project's suite is **currently red** (186 failures/errors, dominated by Spring context loads that need a database). That is a finding about the project, not a defect in the verifier: the verifier now reports it accurately instead of failing opaquely.

Boundaries: `verify` proves what the configured command reported in fresh report files. It does not prove the suite is complete, that `expectedCases` is exhaustive, or that a green run means the change is correct.

## 4.6.0 — domain ↔ rule linkage, router table, achievable readiness

Date: 2026-11-09. Windows, Node built-in test runner, disposable fixtures, plus a real project.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **62 executed, 62 passed, 0 failed, 0 skipped**. New case covers both directions of the link: a `confirmed` domain with no rule and no `noConstraint` is an error; setting `noConstraint` settles it; a rule declaring an unknown domain fails; a rule whose domain record does not list it fails; a dangling rule id fails; a record without the `rules` array fails with an actionable message; and `noConstraint` on a `pending` domain fails.

The gap this closes was reproduced before the change: with all twelve domains `confirmed` and evidence recorded, an empty `rules/project/` still returned `ok: true`.

Verified on the validation project after linking 5 rules to two domains:

- removing `PR-001` from the `identity` record produced `Project rule PR-001 declares domain identity but that coverage record does not list it`, and restoring it cleared the message;
- `check` reports 2 real errors (the ledger UPDATE/DELETE), 10 internal pending items and **2 external** items (CI, client discovery) that no longer block readiness;
- `check --ready` is now false only because of work the project can do: 2 open domains, 7 scoped check warnings, 1 missing suite.

Boundaries: the link proves a rule was *recorded and routed*, not that it is correct or that anyone follows it. `noConstraint: true` is a declaration a human must be able to defend.

## 4.5.0 — the commit-time gate enforces project rules

Date: 2026-11-09. Windows, Node built-in test runner, disposable fixtures.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **61 executed, 61 passed, 0 failed, 0 skipped**. New case: a project check that honours `--files` blocks `gate pre-commit` only when a violating file is staged; unstaging the same file lets the gate pass while the file still exists with legacy content.

Verified on the validation project: with the tools and hook synced, `gate pre-commit` returns `ok: true` and `staged: 0` on a clean index; calling a check directly with `--files <one clean file>` yields no findings, with `--files <the violating file>` yields the single prohibited UPDATE, and full `check` still reports the same 2 errors and 12 pending items.

Defect this fixes: before 4.5.0 the generated `pre-commit` hook ran only the generic 5-rule scanner, so a staged prohibited UPDATE would have been committed; only a manual `check` caught it.

## 4.4.0 — per-file disposition instead of all-or-nothing

Date: 2026-11-09. Windows, Node built-in test runner, disposable fixtures.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **60 executed, 60 passed, 0 failed, 0 skipped**. Three cases were rewritten for the new semantics — an unmanaged `AGENTS.md` is skipped while everything else is generated, a managed `AGENTS.md` is merged in place with surrounding text preserved, and a workspace child block without markers is skipped rather than refusing the run — and the merge path is covered for idempotence.

Reproduced on a disposable project containing only a three-line `AGENTS.md`: `init --write` produced 79 files, printed `Left untouched (1): AGENTS.md`, and left that file byte-identical; a second run reported the same single skip and changed nothing. Replacing that file with a stale managed block plus a team section produced `update: AGENTS.md`, refreshed the block, and preserved both the header lines and the team section.

Boundaries: "skip" is a decision, not a merge. A skipped instruction, rule or registry is still the user's responsibility to reconcile, and `check` reports an unregistered generated artefact rather than guessing an intent.

## 4.3.0 — multi-repository workspaces

Date: 2026-11-09. Windows, Node built-in test runner, disposable fixtures and a disposable local workspace.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **59 executed, 59 passed, 0 failed, 0 skipped**. New cases cover: a multi-repository workspace generating the child entry blocks, `.ai/rules/multi-repo.md`, the `Repositories` section, `workspaceRepos` and the `multi-repo` capability, plus a re-run merging a child block while keeping surrounding text; refusing a child `AGENTS.md` that has no managed block; `sync` creating and refreshing child blocks and preserving user text; `check` requiring a marker pair, an own Git root and a `.gitignore` rule for each declared repository; `scan --repo` reading a child repository's index instead of the workspace root; and `gate install/uninstall` configuring both the workspace and the child, with `../.ai/hooks` as the child's expected path.

Also verified on a disposable workspace (umbrella + `service-api` + `service-engine` + `docs`, each its own Git repository): `check` passes; `gate install --write` reports `installed: true` for all four; a dangerous staged file in a child repository is blocked by the inherited pre-commit hook with the `LOG-PRINT` finding; a clean commit in a child is silent; and a documentation-only child commits normally.

Known limitation found during the demo: a project that has already been generated keeps its own copy of the tools, so template fixes do not reach it without an upgrade step. Regenerating or copying `.ai/tools` was required manually; a versioned upgrade command is not implemented.

## 4.2.0 — BOM tolerance, directory links, decision log

Date: 2026-11-09. Windows, Node built-in test runner, disposable fixtures.

```powershell
node --test init.test.mjs runtime.test.mjs project.test.mjs
```

Result: **53 executed, 53 passed, 0 failed, 0 skipped**. New cases cover: BOM-prefixed `project.json` no longer crashes `sync`/`check`; a Markdown link to a directory passes while a missing target fails with `Missing link target`; the decision log rejects a missing `Date:`, a non-ISO date, an owner named `AI` and a duplicate `ADR-###` id; and a project rule whose `source` is `ADR-###` fails when the decision is absent and passes when it exists.

Both defects were reproduced before the fix: a BOM'd `project.json` produced `Unexpected token '\uFEFF'` from `ai.mjs sync`, and `[topic rules](rules/topics/)` produced `link .ai/README.md: Expected file`.

Boundaries: the validator checks the shape of a decision entry, not whether the decision is sound, current, or approved by the named person.

## 4.1.0 — project rule slot, project checks, generated intake checklist

Date: 2026-11-09. Same runner and fixtures.

Result: **49 executed, 49 passed, 0 failed, 0 skipped**. Added: generated homes for the project-rule router, project checks and intake checklist (asset, route and capability registration, twelve-domain rows, no unresolved placeholder); project-rule validation (missing router link, missing `source`, duplicate id, malformed id, non-`.ai/checks` path, missing check script, missing frontmatter); project-check execution (error, warn, non-zero exit, non-JSON, empty message, invalid severity, exact waiver, script removed); and the generated-layout section for new projects.

Also verified on a disposable generated project: a violating file produces `Project check .ai/checks/migration-name.mjs: <file>:0: <message>`, and renaming it restores `ok`.

## 4.0.0 — existing/new Java modes and sole Kiro workflow

Date: 2026-11-08. Windows, Node built-in test runner and disposable local Git fixtures. Executed through the validation verifier:

```powershell
node .ai/tools/ai.mjs verify --run --suite ai-scaffold
```

Result: **46 executed, 46 passed, 0 failed, 0 skipped, 0 expected cases missing**. The independently inventoried suite covers all three toolkit test files. Fresh JUnit evidence was validated, not merely process exit status.

New coverage includes editable Java defaults and actual feature-first directories, existing-project preservation, non-Java/alternative-workflow rejection, required Cloud design and declared service directories, canonical Kiro source hashes and adapters, manual workflow/Git disabling, mandatory Git with explicit target-local initialization, parent-repository/conflict protection, Jira references without credentials or network access, and unsafe paths/pre-existing application detection. Existing runtime, scan, hook, instruction ownership and report-truth regressions remain covered.

Git fixture tests used authorized execution outside the sandbox restriction on temporary Git configuration writes. They did not install hooks or modify Git configuration in the validation repository. No application dependencies, external service calls, commits or pushes were performed in the target project.

The validation project's asset integrity check passed with 138 registered assets and 10 validated reference skills. CI/team policy, actual client loading and business/environment readiness gaps remain pending; this is not production acceptance or a blanket upgrade of customized project output. Only its toolkit verification command and expected-case inventory were updated for the expanded suite.

All five toolkit JSON files parsed. New/maintained toolkit text had no trailing-whitespace findings; the 10 source Kiro bodies retain their original bytes, including original whitespace, to preserve provenance. Tracked `git diff --check` passed. New Java output supplies directories and standards, not a runnable application or proof of dependency compatibility.

## 3.0.0 — unified instructions

Date: 2026-11-07. Executed through the validation project's generated verifier:

```powershell
node .ai/tools/ai.mjs verify --run --suite ai-scaffold
```

Result: **34 executed, 34 passed, 0 failed, 0 skipped, 0 expected cases missing**. Includes the previous tool regression suite plus canonical instruction ownership, thin client entrypoints, directory-only introduction/evidence separation and inheritance by new implementation. The four new cases were also run independently before the full suite.

Generated project asset checks and managed-entrypoint preview passed. Canonical instructionSources are instructions/core.md and instructions/workspace.md; old live operating sources are retired after merging/archiving. Detailed file evidence remains outside the directory-level overview. Project readiness remains pending for previously documented policy/environment decisions; no new claim of business/production acceptance is made.

## 2.0.0 — historical validation

Date: 2026-11-07. Platform: Windows; Node built-in test runner, local Git and isolated temporary fixtures. No production services or business data used.

Executed:

```powershell
node --test init.test.mjs runtime.test.mjs
```

Result: **30 tests passed, 0 failed, 0 skipped**. Sandbox initially blocked Git configuration writes in temporary test repositories; the final complete run used authorized execution outside that restriction. Git initialization, commits and hook installation tests changed only disposable fixture repositories. Target-project hooks, staging area and Git configuration were not changed.

Covered: preview/idempotence/conflict refusal, path/link/junction rejection, capability exclusions, missing assets/routes/coverage, module readiness, managed-block preservation, redacted candidates, index versus worktree, unchanged baseline, every outgoing commit, merge additions, hook opt-in/conflict/uninstall, parent-repository protection, valid/stale/zero-executed/failed/skipped/missing/duplicate-aware JUnit verification, count/malformed-XML rejection and generated CLI operation from another cwd.

Read-only preview using the current project's configuration produced 62 planned files: 15 topic rules, 4 workflows, 7 tool modules and 10 module adapters, in addition to facts, registry, coverage, baselines, reports, skills, dormant hooks and entrypoints. Existing customized files were reported as conflicts; the project's `.ai` was not overwritten.

`git diff --check` passed. The root ignore rule was narrowed to keep other local tools ignored while allowing the toolkit directory to be versioned. No commit or push performed.

Boundaries: no claim of business-code compliance, production acceptance, actual AI-client discovery, external skill integration, CI/protected merge enforcement or exhaustive secret detection. The checker supports conservative testcase-based JUnit; other report formats need tested adapters. Project verification commands, discovery inventory, module evidence and pending integration decisions still require adaptation when applying the template.
