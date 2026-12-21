# Local gates and exact exceptions

Generated hook files are dormant until explicitly installed. Preview with `node .ai/tools/ai.mjs gate install`; apply with `--write` only when authorized. Installation rejects another hooksPath. `gate status`/`doctor` reports configuration only. Uninstall also requires `--write`. This tool configures the target and explicitly declared workspace repositories, never global Git.

In a declared multi-repository workspace, `gate install` configures the workspace root **and** every child repository that is checked out and is its own Git root, using a relative `core.hooksPath` per repository. Repositories that are missing or not their own Git root are reported as skipped and left untouched. The `status` report lists every repository separately.

The target must be its own Git repository root. Nested projects are refused so that parent-repository hooks cannot be changed accidentally. In multi-repository workspaces, adapt and initialize each actual repository separately; undeclared children are not installation targets.

## Three hooks, and what each one proves

| Hook | Moment | What it checks | Scope |
|---|---|---|---|
| `pre-commit` | before a commit is created | staged candidates, every `.ai/checks/*.mjs`, the migration index, and that a change to the gate is not folded into a business change | staged files only |
| `commit-msg` | before a commit is created | the subject against the confirmed convention | the message being written |
| `pre-push` | before commits leave the machine | the same checks over every outgoing commit, exceptions the change adds, then the project's build and test suites | the range the push would add, and a clean checkout of its tip |

A blocked hook prints one JSON report. Every finding carries its `file`, `line`, `rule`, a `fingerprint`, a static `advice` and the three values an exception would need (`waiver`). A `summary` array repeats the same facts as plain lines. **No report ever quotes the matched source line or a credential value.** A `NOT-SCANNED` entry means a file could not be examined and fails the gate like a finding.

Hooks are bypassable with `--no-verify`; no CI or protected-merge guarantee is implied. The server-side gate below exists for that reason.

## What a push proves: build and tests

The static gates read text. They cannot tell whether the code compiles, whether a test passes, or whether the AI that wrote the change invented an API. Only running the project's own suites can, so `pre-push` does that — and does it in the one place that is easy to get wrong:

- **Against the pushed commit, not the working copy.** The suites run in a throwaway checkout of the tip (`git worktree`), which is removed afterwards. An agent that commits with `--no-verify` and fixes afterwards, or that keeps editing after committing, cannot make a broken commit look healthy.
- **Only after the static review passes.** There is no reason to spend minutes of test time on a change that is already refused for a plaintext credential. When that happens the report says the suites were *not started*.
- **Shared time budget.** Every distinct pushed tip is checked once. The push shares `push.budgetMs` (default 300000 = 5 minutes) across all clean checkouts and suites. Pending tips and suites are reported if the budget runs out and the push fails. Put fast compile checks and critical tests first. Checkout and cleanup may add overhead.
- **The suites the pushed revision declares.** The configuration is read from the checkout, so a working-copy edit to `.ai/verification.json` changes nothing.

The suites are the ones in `.ai/verification.json`: a `build` kind for compile and type checks, a `test` kind for whatever produces a JUnit report. Start with a compile suite — it is the cheapest check there is against code that was invented — and add the unit tests that cover the change. Full and integration suites belong on the server or in a nightly run; a push hook that takes a quarter of an hour teaches everyone `--no-verify`.

**No suites configured.** The push report says so in a `VERIFY` line. Whether that stops the push is `push.requireSuites`: `true` for a project generated with the layout for suites, `false` for an existing project that may not have automated tests yet. Either way it is never silent.

The report's `verification` object lists every suite with its status, executed, failed and skipped counts and its problems; a passing suite appears as `VERIFY <id> passed: N executed, 0 failed`. If the working copy has uncommitted changes, a `WORKTREE-NOTE` line says that the *project checks* ran against that copy — they read files, not commits — while the suites did not.

## The gate protects itself

Everything above is only worth something if changing it is visible. Two rules make sure it is.

**A change to the gate is a commit of its own.** `GATE-CHANGE` (blocking, never waivable) refuses a commit that touches a gate file *and* something else. The gate files are: `.ai/gates/`, `.ai/hooks/`, `.ai/tools/`, `.ai/ci/`, `.ai/verification.json`, `.ai/scan.json`, `AGENTS.md`, `CLAUDE.md`, `.kiro/specs/*/spec.json`, and the pipeline files the host reads (`.gitlab-ci.yml`, `.github/workflows/`, `Jenkinsfile`, `azure-pipelines.yml`, `.circleci/`), at any depth, so a workspace child repository's entry file counts too. Deleting one counts. Committed alone, a gate change goes through and shows up as one line in review. `pre-push` and the server-side gate apply the same rule to every commit in the range, so a folded edit does not get lost in a long branch.

**An exception added by the change is named.** `EXCEPTION-ADDED` is a `review` line in the push report for every exception entry the range adds, with its rule, its object and who it claims as approver. It does not block; its job is to make sure that a waiver never travels unnoticed inside the change it excuses. The report of a blocked commit prints the three values an exception needs — that is for the human approver, and it is also why the approver must be someone other than the author: the tool validates the shape of an approval, never its truth.

**Gate code is compared with its baseline.** `check` hashes `.ai/tools/`, `.ai/hooks/` and `.ai/ci/` against the hashes recorded in `.ai/provenance.json` when the project was generated, and lists every file that differs. Customising the gate's code is allowed; doing it unnoticed is not. Policy files (`.ai/gates/config.json`, `exceptions.json`) are not compared: they are the project's to fill in and are validated field by field instead.

## Candidates

A candidate is text or a path that matches a rule. It is not a verdict. `blocking` candidates fail every scan; `review` candidates fail only under `--strict`, which is what the hooks use; `info` candidates are reported in every mode and never fail anything — they exist so a report can name something a reviewer should see without stopping the author.

**Secrets (`blocking`).** Outside a test path these can never be waived: change the value.

| Rule | Shape it recognises |
|---|---|
| `SECRET-PRIVATE-KEY` | a PEM private key block |
| `SECRET-CLOUD-KEY` | an AWS or Aliyun access key id |
| `SECRET-TOKEN` | the token formats of GitHub, GitLab, Stripe, Slack, Google and OpenAI-style vendors |
| `SECRET-JDBC-PASSWORD` | a JDBC URL with `password=` in it |
| `SECRET-URL-CREDENTIAL` | any URL of the form `scheme://user:password@host` |
| `SECRET-ASSIGNMENT` | a quoted literal of 12+ characters assigned to a secret-named key, in any file |
| `SECRET-CONFIG-VALUE` | in configuration and script files, a secret-named key holding a literal value instead of a reference |

A value that *names* a secret is not one: `${DB_PASSWORD}`, `$DB_PASSWORD`, `%DB_PASSWORD%`, `ENC(...)`, `{{ vault }}`, `@db.password@`, `<your-password>`, `changeme`, `********` and the like are accepted in every form. Assignment checks apply only to configuration and script files (yml, properties, env, json, xml, conf, cfg, ini, toml, sh, ps1, bat, cmd); message bundles such as `messages*.properties` and `i18n/` are skipped, because a label named `password` is not a credential.

**Test integrity (`review`).** These apply to test paths only: `src/test/`, `test/`, `tests/`, `__tests__/`, files named `*.test.*`, `*.spec.*`, `*Test.java`, `*Tests.java`, `*IT.java`, `*_test.go`, `test_*.py` and their equivalents.

| Rule | Shape it recognises |
|---|---|
| `TEST-DISABLED` | `@Disabled`, `@Ignore`, `.skip(`, `.todo(`, `.skipIf(`, `xit(`, `@pytest.mark.skip`, `t.Skip(`, `[Ignore]`, `Skip = "..."`, `enabled = false` |
| `TEST-FOCUS` | `.only(`, `fit(`, `fdescribe(`, `iit(` — the rest of the suite silently does not run |
| `TEST-EMPTY` | `assertTrue(true)`, `assertEquals(x, x)`, `expect(true).toBe(true)`, `assert True` |

A skipped or tautological test is how a failing suite is made green without fixing anything. A deliberate skip needs an approved exception for that exact line.

**Files (`blocking` / `review`).**

| Rule | Severity | Shape it recognises |
|---|---|---|
| `FORBIDDEN-FILE` | blocking | files that are private by nature: `.env` and `.env.*` other than example/sample/template, `.netrc`, `.pgpass`, `.htpasswd`, `.git-credentials`, `.auth`, `id_rsa` and siblings, `.ssh/`, `.aws/credentials`, `.kube/config`, `secrets.*`, `credentials.json`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.kdbx` |
| `TEXT-BOM` | blocking | a UTF-8 byte-order mark at the start of a source or configuration file (javac, shell shebangs and Java properties loaders all break on one). Markdown and PowerShell are exempt. Reported only when a change touches the first line, so an untouched legacy file is not re-reported |
| `ARTIFACT-FILE` | review | local output and runtime state: `*.log`, `*.pid`, `dump.rdb`, `*.hprof`, `*.class`, `*.orig`, `*.rej`, `*.bak`, `.DS_Store`, `Thumbs.db`, archives and binaries, `node_modules/`, `__pycache__/`, `coverage/`, `.idea/workspace.xml`, and credential-bearing tool configuration such as `.npmrc`, `.pypirc`, `.m2/settings.xml` |
| `IGNORED-FILE` | review | a file the change **adds** although a repository ignore rule matches it — what `git add -f` produces. Only the repository's own rules count; a developer's global excludes do not, so the same commit does not pass on one machine and fail on another |
| `LARGE-FILE` | review | a file above `maxBytes` in `.ai/scan.json` (default 1 MiB). It is reported and not content-scanned |

**Code quality (`review`).** `LOG-PRINT` (console or stack printing), `LOG-MESSAGE` (only `getMessage()` reaches the log), `EMPTY-CATCH`, `SQL-DYNAMIC` (`${...}` text substitution in XML or SQL), `TOKEN-JWT` (a signed web token written into source).

**Code normalisation (`info` / `review` / `blocking`).** A code value (event name, status, type, channel) is normalised in exactly one place — the contract library — and everywhere else it is compared exactly. These rules read code files only, never prose that quotes a pattern; test paths are skipped, and a conversion inside the contract library is not reported at all. Declare the library's path under `codeContractPrefixes` in `.ai/scan.json` (each entry ends with `/`).

| Rule | Severity | Shape it recognises |
|---|---|---|
| `CODE-SQL-CASE-FUNCTION` | info | `lower(`, `upper(`, `initcap(`, `ILIKE` in a query or DDL — the database is normalising a code column. Reported, never a reason to stop: search matching and expression indexes are legitimate; say why in review |
| `CODE-CASE-CONVERSION` | review | `.toUpperCase(` / `.toLowerCase(` on a code value, or a method reference such as `String::toLowerCase`, outside the contract library. Under the hooks this stops the commit and passes only through an exact, human-approved exception that states why this point must convert |
| `CODE-CASE-INSENSITIVE` | review | `.equalsIgnoreCase(` — it hides values that do not agree instead of proving they match |
| `CODE-DB-ROUTINE` | blocking | `CREATE [OR REPLACE] [CONSTRAINT] TRIGGER / FUNCTION / PROCEDURE`. New database routines are refused; the logic belongs in application code. An existing one is kept only through its own reviewed exception |
| `CODE-MISSING-TO-EMPTY` | blocking | `.asText("")` — a missing value is turned into an empty string, moving the failure where no one is looking |

**What a line rule cannot see.** A line rule reads one line of a change. Three things are invisible to it, and each is reported only for the lines the change touched.

| Rule | Severity | Shape it recognises |
|---|---|---|
| `EMPTY-CATCH` (multi-line) | review | a `catch` whose block is empty across several lines. Comments and string literals are blanked first, so a quoted or commented-out example is not read as code |
| `CODE-GUARD-REMOVED` | info | a line the change **deletes** that normalised or validated a value: `.trim()`, `.strip()`, a case conversion, `requireNonNull(`, `@Valid`/`@NotNull`/`@NotBlank`/`@NotEmpty`, `Locale.ROOT`. A guard that moved is a refactor; the reviewer decides, which is why this never stops a commit |
| `SQL-AGGREGATE` | info | `COUNT/SUM/AVG/MIN/MAX(` inside a statement of a `.sql` file or a MyBatis mapper |
| `SQL-NO-FILTER` | info | a `SELECT`/`UPDATE`/`DELETE` with no required `WHERE`: a bare `1=1` or `true` is not a filter, and a condition that exists only inside `<if>`/`<choose>` may be absent at run time. An unresolved `<include>` concludes nothing, and `INSERT` is not a row scan |

The SQL hints read `.sql` files and mapper XML only (a file with a `<mapper` element). A query written in a Java annotation is **not** analysed. `hasFilter` is ported from the project's own battle-tested checker rather than reinvented. Merge commits are not judged for removals: which parent removed a line is not decidable from a combined diff.

## Migrations

Versioned migrations are immutable history. The gate compares **Git trees**, never a working copy: the index against HEAD at commit time, the outgoing tip against the remote tip or the fork point at push time. Locations and naming come from `.ai/gates/config.json`; the defaults are Flyway's, and a project without such a directory is simply not checked.

| Rule | Meaning |
|---|---|
| `MIGRATION-IMMUTABLE` | a published migration's content or mode changed |
| `MIGRATION-DELETED` | a published migration was removed |
| `MIGRATION-DUPLICATE` | two migrations resolve to one version (`V3` and `V3.0` collide; trailing zeros are ignored) |
| `MIGRATION-ORDER` | a new version is below the highest published one, unless `outOfOrder: true` is an explicit project decision |
| `MIGRATION-NAME` | neither a versioned migration nor an allowed unversioned file, or carrying the executable bit |

Only files the change introduces are reported for duplicates and order: a problem already on the target branch is not this change's doing. `R__*` repeatable migrations, `README*` and `.gitkeep` are allowed and may change freely.

## Commit messages

The convention is the team's to state, not the template's to invent. `.ai/gates/config.json` therefore starts with `commitMessage.status: "pending"`: the `commit-msg` hook is installed but enforces nothing, and `check` reports the open decision as a readiness gap. During intake, ask, then set:

- `"confirmed"` — the hook, the push gate and the server-side gate enforce the policy. The generated suggestion is Conventional Commits: `<type>(<scope>): <summary>`, a type from `types`, a subject of at most `subjectMaxLength` characters, and optionally a `ticket` pattern the subject must contain.
- `"disabled"` — the decision is recorded and nothing is enforced.

Merge, revert and autosquash commits are written by Git and are always exempt. A regex written in the JSON file needs its backslashes doubled (`"\\((?:APP|PROJ)-\\d+\\)"`); one with a single backslash is rejected when the file is parsed rather than silently matching something else.

## Server-side gate

Hooks run on a developer's machine, where `--no-verify` and an uninstalled hook are one command away. The same judgement can run on the server:

```
node .ai/tools/ai.mjs gate ci --base <target revision> --head <tip revision>
```

It reviews every commit in the range the way `pre-push` does — each commit's own additions, the commit subjects, the migration tree, the project checks scoped to the touched files — and exits non-zero on any finding. It needs only Git and Node. It **refuses to run without a base**: a missing base is a misconfigured job and must not quietly become a green pipeline. A base of all zeros is Git's "nothing existed before this push"; the change-scoped checks are then skipped and that fact is reported in `skipped`.

Inactive templates for GitLab CI and GitHub Actions are generated under `.ai/ci/`. Generating a project never switches on a pipeline. Adopting one is explicit:

```
node .ai/tools/ai.mjs ci --platform gitlab --write     # or: --platform github
```

The file is written only if none exists. **Enforcing it is a separate step on the host** — GitLab: *Merge checks › Pipelines must succeed*; GitHub: a branch rule or ruleset requiring the `ai-gate` check. Without that setting the job reports but does not block. The templates fetch full history (`GIT_DEPTH: 0` / `fetch-depth: 0`) because the base revision and every outgoing commit must be resolvable; they assume a default branch named `main`, which is a line to adjust if yours differs. They have been verified to generate and to run locally; they have **not** been run on a real GitLab or GitHub runner.

## Delivery receipt

`node .ai/tools/ai.mjs ship` runs every gate over the change **and** the configured verification suites, then writes `.ai/reports/ship-<head12>.json`. It refuses, and writes nothing, when the working tree has uncommitted changes, when a gate fails, or when no verification suite is configured — a receipt requires real test evidence. The receipt records the commit SHA, the tree, the base, each suite's executed/failed/skipped counts with report hashes, and a digest of all of it.

```
node .ai/tools/ai.mjs ship --verify .ai/reports/ship-<head12>.json [--head <sha>]
```

checks that the file is intact and that its head is the head about to be merged. The rule for a merge step: **the receipt's head must equal the merge request's head; an old receipt never covers a new commit.**

Be clear about what this is. The receipt is local evidence, not a trust boundary: whoever can write the file can forge it. It answers one question — did this head actually go through the gates, with real tests, before anyone asked to merge it. The server-side gate is what cannot be bypassed from a laptop.

## Exceptions

`.ai/gates/exceptions.json` starts empty. Entries require rule, object, fingerprint (SHA-256), owner, approvedBy, approvedAt (YYYY-MM-DD), expires, reason and approvalEvidence. No wildcards, expired/future approvals, same owner/approver or named AI self-approval. Tools validate metadata, not the trustworthiness of a claimed human approval; protect review through the team's actual authorization process. No tool command creates or approves exceptions. A blocked finding prints the `waiver` object (`rule`, `object`, `fingerprint`) so a human approver can copy exactly those values; the rest of the entry is theirs to fill in.

Scanner exceptions match rule + exact file + finding fingerprint. Test skip exceptions use `rule=TEST-SKIP`, object `suiteId:classname#testname`, and SHA-256 of that object. Approved skips are reported as skips, not passes. Broad directory/whole-suite waivers are not supported.

**Secret rules are the exception to exceptions.** They can be waived in exactly one case: synthetic material under a test path, with `"synthetic": true` on the entry. The validator refuses a secret exception that is not declared synthetic, and one whose object is not a test path, so a real credential cannot be laundered through the list. A waiver is per exact line; editing the literal needs a new decision.

Project-check findings use `rule=PROJECT-CHECK`, object = the check path (`.ai/checks/<name>.mjs`), fingerprint = SHA-256 of `<file>:<line>:<message>` with line `0` when absent. A waived finding is reported as pending, never as a pass, and the waiver survives only while the file name and message are unchanged.
