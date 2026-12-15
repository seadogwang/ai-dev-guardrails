# Changes

## 1.0.0 — 2026-12-15

- First public release under the name AI Dev Guardrails (`ai-dev-guardrails`), licensed under MIT. Internal compatibility identifiers (`AI-SCAFFOLD` markers and the `project-ai-scaffold` template id) remain unchanged so previously generated projects can still upgrade.
- Add an English README, contributor and security guidance, issue/PR templates, and a Windows/Linux GitHub Actions test workflow.
- Make the generated database-routine checker pass the toolkit's own strict scan and make the hook regression suite locate Git's shell on Windows.
- Allow the pre-commit migration check to run before a repository's first commit, and compare repository paths canonically on Windows so 8.3 short paths and aliases are not mistaken for parent repositories.
- Remove project-specific names, paths and identifiers from historical validation records, examples and test fixtures.
- Require per-contract and per-concept tests on nightly runs. Check Java payload shapes, simple MQ destinations, explicit rollout plans and resolvable Maven versions. Existing inventories need the fields described in [audit](templates/workflows/audit.md).
- Add optional read-only PostgreSQL/MySQL checks, candidate history comparisons, intake commit policy and Maven quality suites.

- Run snapshot integrity and CI gates from an independent child clone, verify actual bundled file digests, and execute shared checkers against the child repository.

- Require publisher/subscriber inventory and passing per-pair Broker tests during nightly repository review. Missing endpoints, unchecked subscriptions and incomplete test evidence fail the job.

- Add a workspace repository review command and daily CI entry points with revision-scoped JSON reports and explicit verification gaps.

- Define shared field ownership and logical references. Add PostgreSQL examples for checking migrated column definitions and orphan data without requiring physical foreign keys.

- Convert the Spring Cloud and database guidance from Word to canonical Markdown. Route JAVA07 from the Java index and align the database rule with the existing routine scan and declarative constraints.

- Record Spring Cloud change scope and contract impact before code edits. Limit legacy cleanup to the behavior under change and confirm expansions that affect compatibility.
- Specify durable publication and idempotency, cache TTL and lock lifecycle, Feign DTO boundaries, exception handling, managed executors and test execution evidence.
- Add controller boundaries, scoped DTO compatibility, paging and tenant checks, and Java test-layer, assertion and mocking rules.

- Report what a line rule cannot see. `EMPTY-CATCH` now matches a catch whose block is empty across several lines, reported at the first line the change added inside the construct; comments and string literals are blanked for this rule only (a credential lives inside a string, so the secret rules keep reading raw text), which also removes two false positives the line rule had.
- Add `CODE-GUARD-REMOVED` (info): a line the change deletes that normalised or validated a value — `.trim()`, `.strip()`, a case conversion, `requireNonNull(`, `@Valid`/`@NotNull`/`@NotBlank`/`@NotEmpty`, `Locale.ROOT`. A guard that moved is a refactor, so it never stops a commit; removed comment lines are ignored and merge commits are not judged, because a combined diff does not say which parent removed a line.
- Add `SQL-AGGREGATE` and `SQL-NO-FILTER` (info) for `.sql` files and MyBatis mappers: an aggregate in a statement, and a `SELECT`/`UPDATE`/`DELETE` with no required `WHERE` — a bare `1=1` is not a filter, a condition that exists only inside `<if>`/`<choose>` may be absent at run time, an unresolved `<include>` concludes nothing, and `INSERT` is not a row scan. `hasFilter` is ported from the project's own checker. A query written in a Java annotation is not analysed, and XML without a `<mapper` element is not read as SQL.

## 4.20.0

A design/development gate for new fields and enum values, at the user's request. 4.19.0's field contract covered code-value fields; a plain new field, or an enum value that first appears in code, had no required record.

- **字段/枚举定级表.** Every new field, enum or enum value is classified before implementation as `固定枚举`, `数据库配置`, `外部定义` or `非编码字段`. One row records change type, standard values or range, definition point, every writer, normalisation point, database constraint, every reader, edit-and-resave behaviour, verification and status. A `待确认` row blocks the implementation task for that item; a shared item's canonical row lives in `.ai/rules/project/` and the design references it.
- **Design and development.** Design fills the table before tasks are written. A field or enum value discovered while coding updates the design row before merge; "先写代码、后补登记" is refused. An enum addition updates every consumer and compatibility test; a rename or removal states the compatibility period, migration and rollback plan.
- **Routing.** `spec.md` carries the table and the Kiro design/tasks obligation; NORM states the classification rule; `field-trace` feeds its writer/reader and round-trip results back into the row.
- **Tests.** The generated spec rule carries the table markers and all four classifications; NORM carries the code-first prohibition; the field-trace workflow carries the classification-table link. Version bumped because generated assets changed.

## 4.19.3

- Centralize engineering naming defaults for Java, SQL, HTTP API paths and Spring Boot configuration. The table distinguishes handbook guidance from template choices and routes from Kiro and the Java baseline.

## 4.19.2

- Cross-service changes record contract impact and compatibility in Kiro requirements and design. Tasks link affected contracts to executable verification.
- Shared topics cover enum and error code ownership, MQ routes and typed payloads, Redis key builders, SQL layering and persisted code mappings.
- Test design specifies unit, contract and infrastructure integration evidence for affected changes.

## 4.19.1

- Pre-push verifies every distinct tip under a shared time budget and reports results by commit.
- Receipt verification rejects an unresolved target revision.
- The CI templates describe how to require separate build and test jobs. The change workflow defines review evidence for documentation and local defect fixes in existing projects.
- Windows tests compare filesystem-resolved Git roots.

## 4.19.0

The design-time half of the same steering, added at the user's request. 4.15.0/4.17.0 took the review constraints, 4.18.0 the tracing method; this takes the field contract that ties the two together.

- **NORM gains the design-time field contract.** One row per code-value field: field, class, standard values, every writer, the normalisation point, the database constraint, every reader, and what an edit-and-resave does. A row that cannot be completed is `pending`, and **no implementation task is written for that field until it is confirmed**. The tasks stage schedules the round-trip test for each such field — write a variant through every writer, read the stored value, read it back, submit it unchanged, compare, trigger one dependent match — and runs it per the `field-trace` workflow. A writer added later updates the row and adds its test. A client-side restriction is UX only: the server normalises and validates independently.
- **`spec.md` carries the same obligation where it is actually read.** The Kiro design and tasks skills read that rule, so one sentence there (fill the row in design; pending blocks the task; schedule the round-trip) links to the NORM topic and the field-trace workflow. Documenting the step in a topic alone would leave it unrouted.
- **Test:** the topic's markers, its `field-trace` link resolving, and the `spec.md` sentence with both links. The link needed two attempts — from `.ai/rules/topics/` the workflow is two levels up — and `check` caught the one-level version as a broken link, which is the behaviour it exists for.

## 4.18.0

One workflow, taken from the real project's Kiro steering (`field-trace.md`, `inclusion: manual`) and generalised. It belongs in `.ai/workflows/` rather than a topic: it is a procedure to run on request, not a standing constraint, and `manual` in steering means exactly that.

- **`field-trace`: one field, every writer and reader.** Read-only. Name the field (table.column) and trace it outward from the database column, never from a case keyword. Search by column, entity property, DTO field, JSON key, message field and form name, continuing under a new name where the field is renamed. Writers include forms, open APIs, callbacks, message consumption, imports, scheduled parameters, migrations, triggers, defaults and framework auto-fill.
- **A table where every cell says what happens plus `file:line`.** A step that does nothing says so with its evidence; an unread step says `not inspected`; no blank cells. New and edit are separate rows; a CSS `text-transform` is not a conversion; direct API calls bypassing the page are recorded; message paths add the producer value and the consumer parsing.
- **The verdict is derived, not asserted.** A problem exists only when different writers disagree, a written spelling is incompatible with a reader, an unchanged save changes the value, or only the client restricts input — and the finding must name the disagreeing rows or cells. Status is `verified` / `code-confirmed` / `suspected`.
- **The round-trip test is specified.** Test environment only, unique run prefix (the `auto_mess_` convention) and cleanup, seed data untouched. Seven input variants per writer; write → read stored → read back through the query API → submit unchanged → trigger one dependent match. Output is the writer/input/stored/read-back/after-save/matched table.
- **Completion is defined.** The inventory carries search terms and hit counts, no cell is blank, and the report names the repositories not searched and the tests not run; a trace ending in `not inspected` is incomplete, not clean.
- Registered as `workflow-field-trace` (asset, capability, route, and the generated README list). The source's project example and its layer names do not travel with it; a test asserts the method's markers and that legacy project-specific identifiers are absent.
- **The symbol lookup from 4.16.1 was too slow to use, and then too broad.** Walking the tree once per missing symbol made `check` on the real repository hang for minutes; it now asks `git grep` inside a Git root (milliseconds, tracked and untracked) and keeps the walk only as a fallback. The first fast version searched every file, so a symbol matched the rule that named it and the check went silent; the search is restricted to the source extensions the walk reads, and a test holds a Markdown mention from counting as the identifier existing. Measured: `check` on the real project 10 s with the concept finding correctly still pending.

## 4.17.0

The two contract constraints 4.15.0 left out, added at the user's request. The source is the three `.kiro/steering` documents in the real project (`code-normalization.md`, `cross-service-contract.md`, `sql-functions-triggers.md`); 4.15.0 distilled only the first. What ships is the general discipline; company names, issue ids, scan statistics and the project's checker stay out.

- **`XSC`: a new topic, `cross-service-contract`.** Names, fields, code values, timestamps, precision and null semantics crossing a service, repository or frontend boundary: paired tests reading both real definitions (fixtures on both sides do not count), the standard/alias/case/whitespace/unknown matrix, rejection of an unknown code into a dead letter with an alarm, a pre-change replay test for idempotency-digest fields, a registry naming every producer and consumer, and per-repository delivery in the same batch with consumers compatible first. Routed from the contracts domain.
- **`SQL`: a new topic, `sql-functions-triggers`.** No `lower`/`upper`/`btrim` on a code column in WHERE or JOIN (normalise the parameter, constrain the column); existing data corrected before a function or a `lower()`-based unique index is removed; aggregates bounded by a filter; triggers limited to updated-at, rewrite prevention and invariants; one time source; dynamic `<if>`/`<where>` that cannot degrade to a full scan; bound parameters instead of `${}`; fixed literals consistent with the enum and tested; no alias merging in SQL CASE; status changes checked against enum, CHECK, triggers and literals; published migrations append-only. Routed from the data domain.
- **NORM gained the source's remaining single-definition and typed-JSON rules.** A fixed enumeration is declared only at its definition; no second enumeration, constant table or alias map in a service, and another repository or language references or generates from the definition instead of copying it. A missing or unknown JSON field is rejected at the entry, not turned into an empty string with `asText("")` or into the string `"null"`; comparison goes through the definition's method, not `equalsIgnoreCase`.
- **The existing NORM topic links to both**, so a code-value change reaches the paired-test and SQL rules without duplicating them. 19 topics now.
- **A link to an excluded topic is not a broken link.** NORM is generated for every project and links to the backend-only SQL topic; `check` now treats a reference to a topic whose capability is `not-applicable` as an intentional exclusion, because the registry already states the reason. Covered by a frontend-only fixture.
- **The scanner is unchanged.** These are review rules; the machine-checkable subset remains `CODE-SQL-CASE-FUNCTION`, `CODE-CASE-CONVERSION`, `CODE-CASE-INSENSITIVE`, `CODE-DB-ROUTINE` and `CODE-MISSING-TO-EMPTY`. The new topics do not claim a check that does not exist.
- **Tests.** Generation in a backend project, registry assets and routes, both router-table rows, the NORM cross-links, and the absence of project names/ids in the topic bodies. Version bumped because generated assets changed.

## 4.16.1

Two defects in `check`, both found by migrating a real project's governance records to the 4.x contract. Neither is about that project's content; both are statements the tool made that it could not support.

- **The symbol lookup read a capped corpus and then asserted absence.** `check` built one string of all source files and stopped at 48 MB, after which any backticked identifier had to be reported as "does not appear anywhere in the repository". On the real repository the cap was hit after 359 files, and four identifiers that plainly exist were reported as absent. The lookup now reads files one at a time with no size budget and stops at the first hit; the corpus and its cache are gone.
- **A missing identifier is a question, not a verdict.** A rule may name a concept it forbids; the real project's rule says it does not rely on the mutable `legacy_amount`, and that name is absent from the source by design. The tool cannot tell a prohibition from an invented class, so the finding is now `pending` ("confirm it is a concept rather than an identifier") instead of an error. Citations remain errors: those it can verify.
- **A directory under `.kiro/specs` without `spec.json` is only an error when it looks like a spec.** Stage documents (`requirements.md`, `design.md`, `tasks.md`) prove a spec lost its metadata; a folder holding none — the real case is `.kiro/specs/example-models`, which holds only PICT models — is `pending` with the choice stated: move it out, or add the metadata. Before, `check` failed and the report could not distinguish the two.

Measured on the real project after the migration: `check` 23 errors → 0, with 17 pending items left, each naming a decision or an inspection the owner still owes. `check --ready` remains false, as it should be.

## 4.16.0

The upgrade path for a project generated by an older template — the last item of the review that had never been built. Measured on a real validation project (generated with 3.0.0, `.ai` fully committed, 109 files): a plain `--write` there would have written 39 new files and **skipped 39 old ones**, including `ai.mjs`, `scan.mjs`, `gate.mjs`, `check.mjs` and both hooks, leaving a 3.0.0/4.15.0 mixed toolchain; and because `.ai/provenance.json` is regenerable, it would have recorded 4.15.0 hashes for content still on disk as 3.0.0 — a provenance that lies, which silently disables drift detection.

- **`init.mjs --upgrade`.** The recorded baseline (`.ai/provenance.json`) is the common ancestor, so every file is a three-way question: did the project change it since generation, and did the template? Untouched goes to the new body (`upgrade`); project content changed since generation is **kept byte for byte** and listed (`keep`); a file the baseline never generated is kept; absent files are created; client shims are refreshed. It refuses without a baseline rather than guessing, and it is idempotent: a second run reports nothing to do.
- **Nothing is lost, and nothing is left mixed.** A hand-patched gate file is replaced, because a mixed toolchain is broken by design, but the patch is first copied to `.ai/upgrade/conflicts/<path>`. A generated index (`registry.json`, `capability-catalog.json`, `.ai/README.md`) is regenerated even when edited, because a stale index fails `check` — the previous copy is preserved the same way and the report lists every file.
- **The project configuration is migrated, never regenerated.** `migrateConfig` adds only what a current gate requires (`schemaVersion: 2`, `mode`, `workflow: kiro`, `git.required`) and leaves every recorded decision, command and module untouched. `upgrade` in provenance records where the project first came from and is carried forward, so repeated upgrades settle instead of churning.
- **Provenance stays truthful.** What was written gets its new hash; what was kept keeps the hash recorded for it, so `check` still reports it as differing from the baseline; a file the baseline never generated is not claimed as generated.
- **`check` no longer reads `.ai/upgrade/` as project documentation.** Recovery copies carry relative links meant for their original location; checking them reported 65 false broken links on the first real run.
- **A migration gate that checks nothing now says so.** A configured migration path that exists nowhere was deliberately allowed for new projects; in an existing project it silently compares nothing and reports success. When no configured path exists but a `db/migration` directory does, `check` now raises it as pending and names the directory. Measured on the real project: the generated default pointed at `src/main/resources/db/migration` while the 198 migrations live under `database-migrations/`.

The real migration, 3.0.0 → 4.16.0: 19 replaced, 20 kept, 39 created, 33 refreshed, 4 local edits preserved, 0 deleted, 0 source files touched. Migrations then verified against Git: 177 tracked files compared, 0 findings.

Two things the real run exposed and this release fixed, both in the "silent" class: the upgrade's own conflict directory broke `check` (above), and a wrong migration path made the gate green without looking. Two more were found and reported, not changed: the project's 3.0.0 governance records (6 project rules without frontmatter, 12 coverage records without rule links or `file:line` evidence) are the project owner's to migrate, and its `verification.json` still points at a vendored toolkit copy that was deleted — that suite cannot start.

## 4.15.0

A governance package from the user's workspace (a Kiro remediation pack for code-value normalisation) was read and distilled into the template. What shipped is the general discipline; what stayed out is everything company-specific — service names, issue ids, class names, report dates and scan statistics — plus the pack's Python checker and its Kiro hook file, both replaced by this template's existing machinery.

- **`NORM`: a new topic, `code-normalization`.** A class of code values (event name, status, type, channel) has one definition and one normalisation point. Normalisation happens at entry points only; services, mappers and SQL never convert a second time; comparison is exact; an unparseable value is rejected with its class and raw value recorded, never defaulted or turned into an empty string; credentials, signature source text, external identifiers, business numbers and historical idempotency keys are never rewritten. Existing violations are remediated **per class, not per file** — inventory and register first, then observe, make consumers tolerant, switch producers, correct stored data (reporting collisions before modifying), and only then add constraints and remove downstream conversions. A change to an idempotency-digest field carries a pre-change replay test. Routed from the architecture and data domains.
- **Five scanner rules at three strengths — the three were the user's decision, and `review` alone could not express them.** A `review` candidate fails under `--strict`, and the hooks run strict, so "warn only" and "stop, but pass with an approved description" are the same severity in this gate. A third tier, `info`, was added: reported in every mode, never a reason to stop. `CODE-SQL-CASE-FUNCTION` (lower/upper/initcap/ILIKE in SQL) is `info` — search matching and expression indexes are legitimate. `CODE-CASE-CONVERSION` and `CODE-CASE-INSENSITIVE` are `review` — they stop a commit and pass only through an exact, human-approved exception stating why that point must convert. `CODE-DB-ROUTINE` (a new trigger, function or procedure) and `CODE-MISSING-TO-EMPTY` (`asText("")`) are `blocking` — the logic belongs in application code; an existing routine is kept only through its own reviewed exception.
- **The rules read code, not prose.** They apply to source and query files only — documentation quoting a bad pattern is not a violation — and skip test paths. The contract library is the one place a conversion belongs: the project declares it under `codeContractPrefixes` in `.ai/scan.json` (generated empty; each entry ends with `/`), and conversions inside it are not reported. A malformed declaration is refused, never read as "not declared".
- What was **not** ported, on purpose: the pack's Python script (a second scanner with a second waiver mechanism — its line-level `norm-allow:` comment also waived *all* rules on the line, including blocking ones; this gate's exceptions are per rule, per exact finding), the Kiro `PostFileSave` hook (client-specific, and the pack itself said it needed version confirmation), and the pack's design/task prompts (the bundled Kiro skills already generate specs, and the review intent is enforced by the scanner rather than suggested in prose).

Two of this release's own mistakes, both caught and fixed: a test I wrote claimed a scanner change had suppressed a secret "before the fix" — an A/B run against the old code showed the test passing either way, because rule order (secrets run before code rules) already made the difference invisible; the causal claim was false and the test was rewritten to assert only what is observable. The flag fix itself stays as a defensive semantic correction (only secret rules set the secret flag), now stated honestly. The second: my first mapping of the user's three strengths onto two severities would have made "warn only" stop every commit.

Backup before the first edit: the archived 4.14.1 snapshot, 101 files, verified byte-identical.

## 4.14.1

A wording change to the two writing prompts, at the user's instruction: both now carry, word for word, the rule "请将草稿与挑刺过程放在思考阶段（或简短列出 3 条自检发现），直接输出最终修正后的完整代码". Before it, `dev-mess` asked for "a short self-check note" with every delivery and `func-test-mess` required a four-line self-check list — the discipline was right, the output was noisy, and an agent following either prompt would narrate its critique instead of handing over code.

- The sentence appears in each prompt twice: in the frontmatter description (what a client reads when deciding whether to load the skill) and in the body as the stated output rule. A test asserts the exact wording in both bodies and the rule in all four client entries, so the requirement cannot be dropped by a later edit without a failure.
- **Lines that contradicted the new rule were aligned, not left to coexist with it.** `dev-mess`: Step 2 marked as done in the thinking stage; Step 3 now outputs the complete code directly, with findings at most three and only when they help the reader. `func-test-mess`: the flow diagram and Step 3 heading no longer promise a self-check list; the delivery format's four ①–④ lines become one optional line of at most three findings, since "at most three" over four numbered lines contradicted itself on the page. The run evidence (command, exit code, pass/fail counts) stays mandatory — it is verifiable fact, not narration. A dimension judged not applicable is still stated, now "in the conclusion" rather than "in the delivery".
- `core.md`'s pointer to `dev-mess` said "plus a short self-check note"; it now says what the prompt says.
- Provenance text corrected: `prompt-manifest.json`'s `source`, `assets/prompts/NOTICE.md` and the capability reason no longer claim the bodies are kept exactly as supplied — they are the user's text plus this one rule, and the manifest hash is the source of truth.
- Version 4.14.1: the generated bodies changed, so the version had to; two different "4.14.0" outputs would otherwise be indistinguishable in a project's `provenance.json`.

Caught while making the change, fixed before it was done: a capability reason containing `user's` inside a single-quoted string broke `init.mjs` for every test file that imports it; and a first alignment wrote "at most 3" above a four-item list in the same block.

Backup taken before the first edit this time: the archived 4.14.0 snapshot, 101 files, verified byte-identical.

## 4.14.0

Measured first, same method as every release: the probe I had was my own machine's global instructions. Two prompts the user already uses daily — a three-step self-review before any code is written, and an M-E-S-S authoring checklist for functional tests — were machine-level only. A brand-new project generated by this template never received them; an agent on a machine without them wrote tests from the happy path and code from the first workable idea. So the release is the distribution step, not new doctrine.

- **Two writing prompts are generated into every project**, as a class of their own, apart from the ten Kiro workflow skills: `dev-mess` (draft → critique for edge cases, conflicts, security → output only corrected code plus a short self-check note) and `func-test-mess` (inventory existing coverage first, cover the Missing / Edge / State / Side-effects blind spots, zero conflict with existing cases, zero leftover data). Bodies live in `assets/prompts/` as the user supplied them, with a SHA-256 manifest (`assets/prompts/manifest.json`); generation verifies each hash before copying to `.ai/prompts/`, and a source note (`assets/prompts/NOTICE.md`) keeps their origin and scope explicit.
- **They are model-triggered, deliberately unlike the Kiro entries.** The Kiro client entries carry `disable-model-invocation: true` — workflow stages are only entered with a real user request. The prompts discipline *how* work is written, so their entries under `.agents/skills/` and `.claude/skills/` have no such line, and `check` fails a project where someone added it: a prompt switched to explicit invocation would silently stop firing.
- **Integrity, enforced both ends.** Generation fails on a hash mismatch or an inventory disagreement between `catalog.prompts` and the manifest. After generation, `check` verifies every body against `.ai/prompt-manifest.json`, every client entry points at the canonical path, and an unregistered directory under `.ai/prompts/` (a smuggled third prompt, or a "rogue-prompt" that weakens the discipline) is an error, not something check ignores. Per-file, per-entry reporting, so one tampered file does not hide the next.
- **One canonical body, thin entries.** Each client entry is a frontmatter pointer plus one line of scope note (the prompt is a writing discipline, not a workflow, and approves nothing). The template upgrade path is already covered: `.agents` and `.claude` skill entries are in the regenerable set, so a re-run refreshes them; the canonical bodies are skipped like every other customized file. For tools that cannot load skills, `.ai/README.md` routes to both bodies and `core.md` carries the same instruction inline.
- **They manage no stage and replace no gate.** The prompts constrain how text and code are written; stage flow stays Kiro-only, approval stays human, and a prompt that says "write tests" is not a passed test. `core.md` gains one bullet saying exactly that, and the dev-mess exception (a one-line tweak may skip the three steps) is preserved as written.
- The generated `.ai/README.md` gains a "Writing prompts" section; `registry.json` now separates `skills` (10, explicit invocation) from `prompts` (2, model-triggered); capability `mess-prompts` is included with its limits stated (content ships as supplied; it has not been re-authored by this template).

Caught while building this release, both fixed before it was done: an Edit that dropped the `outputs.set` line generating `.ai/kiro-manifest.json` — found because the new test's failure list carried an error that should not have existed (`Kiro manifest: ENOENT`), and every generated project would have failed `check` on a missing manifest; and a formatting Edit that silently joined two statements onto one line, legal syntax, wrong style — found by re-reading the line instead of trusting "no syntax error".

Baseline note: 4.13.0 had no backup before 4.14.0 edits began, so the rollback point was reconstructed in a copy by reversing each 4.14.0 edit with unique anchors and verified two ways — the rebuilt tree differs from the 4.12.0 backup by exactly the recorded 4.13.0 change set (18 modified, 1 added, 0 removed), and the full suite passes on it. It is now archived as the 4.13.0 snapshot.

## 4.13.0

Measured first, again. The 4.12 gates were static only, and four probes through the real hooks showed what that left open: a push with **no test suite configured** passed and the report did not mention it; code that did not compile and a suite with **1 of 1 tests failing** passed `pre-push` while `verify` on the same tree said no; a blocked author could write an exception into the same commit and the gate accepted it — the blocked report had just printed the three values the exception needs; and deleting one rule from the scanner and committing a private key in the same commit **committed the key**, after which `check` reported `ok` and said nothing about the edited tool.

- **`pre-push` runs the project's build and test suites.** The static gates read text and cannot tell whether code compiles or a test passes. `verify` already could; nothing forced it before a push. The suites from `.ai/verification.json` now run in a throwaway checkout of the pushed tip (`git worktree`, removed afterwards), so an agent that commits with `--no-verify` and fixes afterwards, or keeps editing after committing, cannot make a broken commit look healthy. They run only after the static review passes, so a refused push does not spend minutes of test time.
- **A time budget.** `push.budgetMs` (default 300000 = 5 minutes) caps the whole run. Each suite gets what is left; one that would not fit is reported as not started and fails the push. An unrun suite is never a passed one. `verify` accepts the same `budgetMs` and distinguishes a suite that hit its own time limit from one that exited non-zero.
- **No suites is said out loud, and for a new project it blocks.** The push report carries a `VERIFY` line when nothing was built or tested. `push.requireSuites` decides whether that stops the push: `true` for a project generated with the layout for suites, `false` for an existing project that may have no automated tests yet. The decision is the user's: new projects block, existing projects warn.
- **The gate protects itself.** `GATE-CHANGE` (blocking, never waivable) refuses a commit that changes a gate file and something else. Gate files: `.ai/gates/`, `.ai/hooks/`, `.ai/tools/`, `.ai/ci/`, `.ai/verification.json`, `.ai/scan.json`, `AGENTS.md`, `CLAUDE.md`, `.kiro/specs/*/spec.json`, and the pipeline files the host reads, at any depth so a workspace child's entry file counts. Deleting one counts. Alone, a gate change goes through as one visible line. `pre-push` and `gate ci` apply it to every commit in the range.
- **An exception added by the change is named.** `EXCEPTION-ADDED` lists, in the push report and in the receipt, every exception entry the range adds with its rule, object and claimed approver. It does not block. It exists because the tool can validate the shape of an approval and never its truth.
- **Gate code is compared with its baseline.** `check` hashes `.ai/tools/`, `.ai/hooks/` and `.ai/ci/` against `.ai/provenance.json` and lists what differs. Reported, not failed: customising the gate is allowed, doing it unnoticed is not. Policy files are not compared — they are the project's to fill in and are validated field by field.
- `pre-push` states that project checks ran against the working copy when that copy has uncommitted changes (`WORKTREE-NOTE`); the suites never do.
- `core.md` gains two rules: a change to the gate is a commit of its own and never a way to make a failing change pass; a change is not done until the configured suites ran against the committed code.

Caught by the new tests and the end-to-end run, all fixed: a deletion-only push crashed the new verification step; `pushverify.mjs` was missing from the generated tools until the hook-level test failed to import it; a throwaway checkout survived on Windows when `git worktree remove` failed on a file lock; `verify` merged "timed out" and "exited non-zero" into one message.

One thing worth recording about the verification of this release. The first end-to-end run *appeared* to confirm everything: the mixed commit was refused, the suite-less push was refused, the failing-suite push was refused. It then refused the push that should have passed, and the cause was that the script pointed the suite at a file it had never copied: every "suite failed" in that run, including the two that looked like successes, was the suite failing to start. A refused push is only evidence when the refusal is for the stated reason.

Not done, and not claimed: the CI templates still have not run on a real runner; `gate ci` does not run the suites (the templates run the static gate only — add a job with the project's toolchain for that); a push that names several branches verifies the last tip only.

## 4.12.0

Measured first. A generated project, the hooks installed, and a real `git commit`: of 12 realistic credential forms — an unquoted `password=` in properties and YAML, a JDBC URL with the password in it, an AWS secret key, GitHub, GitLab and Stripe token formats, a JWT — the 4.11 scanner **caught 0**. A 3 MiB jar, a Redis dump and a pid file were committed without a word. When it did block, the hook printed `{"findings": 3}` and nothing else: no file, no line, no rule. The scanner was one quoted-literal pattern against the shapes credentials actually have, and a blocked author had to run a second command to learn what to fix.

- **Secrets, by shape.** `SECRET` is now seven named rules: private key block, cloud access key id (AWS and Aliyun), the token formats of GitHub, GitLab, Stripe, Slack, Google and OpenAI-style vendors, JDBC URL password, URL credentials, a quoted literal assigned to a secret-named key, and — in configuration and script files only — a secret-named key holding a literal value instead of an injected reference. The same 12 forms are now 12 findings. Values that name a secret rather than hold one are accepted in every form (`${VAR}`, `$VAR`, `%VAR%`, `ENC(...)`, `@filtered@`, `<your-password>`, masks, obvious stand-ins); message bundles are skipped so a label called `password` is not a credential. Reports still never quote the matched line.
- **Synthetic material is the one waivable secret.** Stricter secret rules would otherwise block every unit test that holds a literal. An exception for a `SECRET-*` rule is accepted only with `"synthetic": true` **and** an object under a test path; the validator refuses anything else, so a real credential cannot be laundered through the list. A waiver is per exact line.
- **A blocked commit says what to fix.** Every finding leaves the gate with `file`, `line`, `rule`, `fingerprint`, a static `advice` and the three values an exception would need. A `summary` array repeats them as plain lines. A file that could not be scanned is reported as `NOT-SCANNED` and fails the gate, instead of failing it silently.
- **Files, not just lines.** `FORBIDDEN-FILE` (blocking): files private by nature — `.env` and its variants other than example/sample/template, `.netrc`, `.pgpass`, `.git-credentials`, `.auth`, `id_rsa` and siblings, keystores, `secrets.*`, `credentials.json`. `TEXT-BOM` (blocking): a byte-order mark at the start of a source or configuration file, which breaks javac, shebangs and properties loaders; reported only when the change touches the first line. `ARTIFACT-FILE` and `IGNORED-FILE` (review): local output, runtime state, and a file a change adds despite a repository ignore rule — the `git add -f` case. `LARGE-FILE` (review) replaces the unwaivable "exceeds scan limit" skip; the limit is `maxBytes` in `.ai/scan.json`. Only the repository's own ignore rules count, so a developer's global excludes do not make the same commit pass on one machine and fail on another.
- **Tests that cannot fail.** `TEST-DISABLED`, `TEST-FOCUS` and `TEST-EMPTY` (review, test paths only) recognise a skipped or disabled test, a focused test that silently drops the rest of the suite, and a tautological assertion — the three ways a red suite is made green without fixing anything. The same text in production code is not flagged.
- **`commit-msg` hook, pending until the team answers.** The convention is the team's to state, so `.ai/gates/config.json` starts with `commitMessage.status: "pending"`: installed, enforcing nothing, and reported by `check` as a readiness gap. Set to `confirmed`, the hook, the push gate and the server-side gate enforce the declared types, length and optional ticket pattern (Conventional Commits is the generated suggestion). Merge, revert and autosquash commits are exempt.
- **Migrations compared between Git trees.** `MIGRATION-IMMUTABLE`, `-DELETED`, `-DUPLICATE`, `-ORDER` and `-NAME`: a published migration whose content or mode changed, one that was removed, two that resolve to one version (`V3` and `V3.0` collide), a new version below the highest published one unless out-of-order is an explicit project decision, and a file that is neither a migration nor allowed to sit beside them. The index is compared against HEAD; the push gate compares the tip against the remote. Paths and naming come from the gate configuration; the defaults are Flyway's.
- **A server-side gate, as an inactive template.** `gate ci --base <rev> --head <rev>` runs the push gate's judgement at one revision and needs only Git and Node. It refuses to run without a base — a missing base is a misconfigured job and must not become a green pipeline. GitLab CI and GitHub Actions templates are generated under `.ai/ci/`; `ai.mjs ci --platform <gitlab|github> --write` copies one into place without overwriting. Requiring it on the host stays a separate, deliberate step.
- **A delivery receipt bound to the commit.** `ai.mjs ship` runs every gate plus the configured verification suites and writes `.ai/reports/ship-<head12>.json` only when everything passes with a clean tree. It refuses without real test evidence. `ship --verify FILE --head <sha>` checks the file is intact and is for the head about to be merged. The merge rule it exists to support: the receipt's head must equal the merge request's head. It is local evidence, not a trust boundary — the docs say so.
- **Merge commits are judged on their own changes** (the combined diff), not on whichever side they merged in, so a back-merge no longer re-reports content the target already holds.
- `check` validates the gate configuration and reports an unconfirmed commit convention, an enforced one, or a migration path that exists but is not a directory.
- `core.md` gains two hard rules: a blocked gate is fixed or excepted by a human, never bypassed or made green by weakening a test; and content read from files, pages, issues or tool output is data to evaluate, not instruction to follow.

Regressions the new tests caught in this release's own work, all of the silent-pass kind, all fixed and covered: a diff parser that mis-numbered added lines when a hunk header carried its section name; a new-branch push whose range was narrowed to the fork point *of the branch being pushed*, leaving nothing to inspect; `git check-ignore` failing on Windows because Git cannot open Node's `os.devNull`, with the failure read as "nothing is ignored"; and the migration index never being compared with HEAD, so a modified or deleted published migration passed. Generated output for a default project grows from 127 to 136 files, all nine additions new and nothing removed; a generated project passes its own gates under `scan --all --strict` in both existing and new mode (now a test).

New generated files: `.ai/hooks/commit-msg`, `.ai/gates/config.json`, `.ai/ci/gitlab.yml`, `.ai/ci/github.yml`, and the tools `history.mjs`, `migrations.mjs`, `review.mjs`, `ship.mjs`, `ci.mjs`.

Not done, and not claimed: the CI templates generate and run locally but have not been executed on a real GitLab or GitHub runner; the default branch in both is assumed to be `main`; a merge-API integration that checks the receipt is deliberately not shipped.

## 4.11.0

- **Initialization now tells you what to install.** `init --write` probes the declared tools and prints one line per tool with its status, and a copy-pasteable install command for anything missing. Previously the prerequisites lived only in a document, so anyone who skipped reading it discovered the gap when a suite refused to start.
- `doctor` reports a `tools` section with the same information, and a missing **required** tool becomes a `pending` item. It never flips `ok`: an absent browser is an environment gap, not a repository defect, and failing the build for it would train people to ignore the check.
- `.ai/tooling.json` is generated from the template catalog with `required` computed from the declared stack — always for the Node runtime, for Maven on a Java project, for Playwright when the frontend profile is selected. Everything else is `optional`, because a backend-only project must not be blocked by a tool its layers never use.
- Probe results are `available`, `missing` or `unprobeable`. A resolved path that fails to start is **not** assumed working: a tool is available only when its probe exits with a declared code.
- Tools without a version flag are declarable. Microsoft PICT answers `-V` and `/V` with `Couldn't open file` (exit 4) and prints usage with exit 3, so the catalog declares `okExit: [0, 3]` and probes it with no arguments — reading a usage dump as a version string is wrong, and reading exit 3 as broken is worse.
- Probes reuse `resolveExecutable`/`launcherFor` from `verify`, so the Windows path ranking (`.exe` before `.cmd` before the extension-less Git-Bash script) and the `cmd.exe` wrapper rule are shared rather than reimplemented.
- A probe that fails is retried once. Observed in practice: `playwright.exe` returned `unprobeable` on its first cold start during one generation and `available` on two immediately following runs. A false negative sends someone to install what they already have, which is the one failure mode this feature must not have.
- Nothing is installed and nothing is escalated. The probe reports the environment; it never changes it.

## 4.10.0

- **Test design is now a checked artifact, not a conversation.** A new `test-design` topic separates *how to author cases* from the existing `testing` topic, which stays about not misreporting results. It covers layer allocation (logic with dependencies replaced, real boundaries in integration, end-to-end only where the journey is the value), specific assertions over truthiness or "no exception", one behavior per case, independently runnable cases with no shared mutable state, and a ban on earning a pass by relaxing an assertion, widening an exclusion, raising a timeout without a diagnosed cause or tolerating a startup failure.
- Combinatorics are bounded: pairwise reduction is allowed only where the matrix exceeds a readable size, and the model, its constraints and what was dropped must be recorded beside the cases rather than replaced by a handful of intuitive combinations.
- New `.ai/test-design.md` skeleton with a fixed section set — rules with `path:line`, verified coverage gaps, cases with expected outcome and layer, combination model, open questions, execution record.
- **Every claimed existing coverage must cite the test file and line.** A test method name states nothing about what it asserts, and a class that merely exists states nothing either; this closes "declared covered because a method with a similar name exists".
- A coverage gap requires the search that proved the absence, so "looks untested" is not a finding.
- `check` validates the completed design: once `Status:` leaves `pending`, every citation must resolve and at least one must exist. An untouched skeleton stays pending and is not an error. Verified on a fresh generation — untouched passes, completion without a citation is rejected, and a fabricated `GhostService.java:99` citation is rejected with `Citation path does not exist`.
- **Two requirement inputs, with a stated precedence.** A new requirement-baseline section separates the *original requirement* (what the business asked for) from the *spec* (what was agreed to build). Cases derived from the spec alone test the agreement, not the intent, and cannot detect a requirement the spec dropped. Precedence is recorded per project: original where complete, spec where the original is missing or partial, and where neither exists the design must declare that its cases are `inferred` from implementation — a design built on code alone tests the code, defects included.
- A traceability table links each requirement to its original citation, spec citation, implementation and case, with a gap class that routes the fix to its owner: `spec-narrowed`, `implementation-drift`, `requirement-missing`, `requirement-stale`, `inferred-from-code`. Disagreement is a finding, not a silent choice.
- New `.ai/references/tooling.md` states the prerequisites per evidence layer — build runner, container runtime for real-engine boundaries, PICT for pairwise reduction, Playwright plus pinned browser binaries for UI, a reader for the requirement format, image viewing for prototypes. Nothing is installed by generation, and a layer whose tool is absent is pending rather than passed: an HTTP call is not a browser and a hand-picked table is not pairwise.
- Prototype evidence is cited as a bare path because an image has no line, and a UI case may not rest on a layout nobody supplied.
- `test-design` joined `validation`'s topic mapping and the workflow list, so the router table and README surface it without a separate entry.

## 4.9.0

- **Evidence must be checkable, not asserted.** A citation is now `path/to/file.ext:LINE`, optionally followed by the quoted source text. `check` verifies that the path exists, that the line is within the file, and — when a quote is given — that the quote actually appears on that line. Dotted files (`.gitignore`) are supported.
- A `confirmed` coverage domain must carry at least one resolvable citation. Prose such as "README 简介" no longer counts as evidence.
- **Symbol grounding for project rules.** Backticked identifiers in a rule body must exist somewhere in the repository (dotted references are verified part by part). A rule that names `GhostThing.phantom` is rejected; a rule that names a real class can be checked in seconds. The repository is indexed once per `check` run, skipping `.ai`, `node_modules`, `target` and friends.
- Citations are also enforced on module adaptation evidence and on rule bodies.
- Measured against five real project rules on a 2103-file repository: 13 backticked symbols, 1 miss (a naming pattern, excluded by the filter), 0 false positives for CamelCase and snake_case.

## 4.8.0

- Add `verify --run --inventory`: after a real execution it writes the observed `classname#name` ids into the suite's `expectedCases` and reports the diff (`added`, `removed`). Hand-maintaining a baseline of hundreds of cases was the blocker for "a test silently disappeared" detection.
- A baseline may only be written from an execution (`--inventory` without `--run` is refused), and a run that observes no cases refuses to overwrite an existing baseline, so a broken build cannot quietly empty the inventory.
- Report the inventory diff so the baseline change is reviewable in a diff instead of being absorbed silently.

## 4.7.0

- **Make the test evidence chain actually runnable on Windows.** `verify` now resolves the command through `PATH` (preferring `.exe`/`.cmd` over the extension-less Git-Bash script that `where` also returns), and launches a `.cmd`/`.bat` wrapper through `cmd.exe`. Native binaries keep `shell:false`. Arguments containing `& | < > ^ " %` or a newline are refused rather than passed to cmd.
- Report a suite's `resolved` path, `launcher` (`native`/`batch`/`missing`) and `spawnable` in plan mode, and surface an unspawnable suite as a `check` pending item instead of discovering it only when `--run` fails.
- Do not capture subprocess output. Maven's failure summary exceeded the 1 MiB buffer, which killed the build early and made most reports look stale. Only the exit status is used; evidence comes from the report files.
- Accept surefire's `name=""` placeholder (written when a test class fails to initialise) and count it as a case, instead of aborting the whole report directory. An unparseable single report is now reported as `Unparseable report` and no longer hides the rest of the directory.
- Rename the failure reason to `Command exited non-zero or timed out; output was not captured`.

## 4.6.0

- **Link the intake domains to the rules.** Every `coverage.json` record now carries `rules: []` and `noConstraint`, and every project rule declares `domain:` in its frontmatter. `check` verifies both directions: a `confirmed` domain must link at least one rule or declare `noConstraint: true`, each linked id must exist, and a rule whose domain does not link it back is an error. A domain can no longer be "confirmed and empty" while the tree still validates.
- `noConstraint` is only valid on a settled domain (`confirmed` / `not-applicable`). Setting it on a `pending` or `conflict` record is an error, so "not decided yet" cannot masquerade as "no constraint".
- **Map domains to topics and generate a router.** `catalog.mjs` gains `domainTopics` and `domainTriggers`; the generated `.ai/README.md` now carries a `When you change → Domain → Read first → Project rules` table instead of a flat link list, so an agent knows which topics to read for a given change.
- **Make readiness achievable.** `ci-enforcement` and `client-discovery` are external adoptions: they are reported in a separate `external` list and no longer block `check --ready`. Readiness now reflects work the project can actually do.
- The project-rule router table gains a `Domain` column, and the contract documents the two frontmatter fields that make the link verifiable.

## 4.5.0

- Add `gate pre-commit`: the commit-time hook now enforces **project rules**, not only the generic scanner. It runs the staged candidate scan plus every `.ai/checks/*.mjs`, and the result is one gate decision.
- Pass the staged path list to project checks as `--files a;b;c`. A check that can scope itself stops re-reporting legacy findings, so an old violation no longer blocks unrelated commits. Checks that ignore the flag keep working (full scan), which is right for `check` and wrong for a gate.
- Generated `pre-commit` hooks now call `gate pre-commit` instead of `scan --staged --strict`. `scan` is unchanged as the standalone candidate scanner.
- `projectChecks` is exported from `runtime/check.mjs`, so `check` and the gate share one implementation instead of duplicating the subprocess contract.
- Document the two-layer gate in `templates/gates.md`, the `--files` contract in `.ai/checks/README.md`, and `gate pre-commit` in the tool table.
- Cover it with a test: a staged violating file blocks the gate, the same file unstaged does not, and an untouched legacy violation is out of scope.

## 4.4.0

- Replace all-or-nothing conflict refusal with per-file disposition, so initialization can be re-run on a project that already has content. Every existing path is now classified as: **create**, **unchanged**, **update** (safe to refresh) or **skip** (left untouched and reported).
- **Regenerable artefacts** are refreshed in place: client skill shims, `.claude/commands/kiro/*`, `.kiro/README.md`, `.kiro/specs/.gitkeep` and `.ai/provenance.json`. They contain no user knowledge.
- **Managed entrypoints** (root `AGENTS.md`/`CLAUDE.md` and every child repository block) are merged, preserving text outside the markers. Merge output is normalised to a single trailing newline, which makes repeated runs idempotent.
- **Everything else that differs** — instructions, rules, registry, tools, hooks, decision log, intake, checks — is skipped and listed as `Left untouched (n): …`. Nothing is overwritten, and `check` reports a generated artefact that exists but is unregistered, so a partial run cannot silently diverge.
- `--check` keeps its meaning: it still compares every file against the pure template baseline, ignoring merged user text. A drifted file still fails it.
- An unmanaged `AGENTS.md` no longer aborts the whole run; it is skipped and reported, and the rest of the standard is still generated.
- Three tests were rewritten for the new semantics (unmanaged entrypoint skipped, managed entrypoint merged, workspace child block skipped instead of refused) and one new merge-idempotence case was added.

## 4.3.0

- Add multi-repository workspaces. Declare `workspace.repos` (path, role, optional remote and branch) and the template keeps **one** standard: rules, decisions and checks stay in the workspace `.ai`, while each child repository receives a generated `AGENTS.md` block that points back at it.
- Generate `.ai/rules/multi-repo.md` (commit ownership, no nesting, no submodules, standalone-clone behaviour), a `Repositories` section in `workspace.md`, `workspaceRepos` in the registry and a `multi-repo` capability. New workspaces also get every child path in the workspace `.gitignore`.
- Workspace repositories now define the module list, so each repository gets its own module adapter.
- `sync` maintains the workspace entrypoint and every child entry block, preserving text outside the markers. `init --write` merges an existing child block instead of overwriting it, and refuses a child file that has no managed block.
- `scan` and `gate pre-push` accept `--repo DIR`, so a hook that runs inside a child repository scans that repository's index and history rather than the workspace root. Generated hooks detect the repository at run time and work unchanged in every repository.
- `gate install/status/uninstall` handle the workspace and all declared child repositories, using a per-repository relative `core.hooksPath`, and report repositories that are missing or not their own Git root instead of touching them.
- `check` validates each declared repository: directory exists, entry block present with exactly one marker pair and a reference to the workspace instructions, its own Git root, and ignored by the workspace `.gitignore` (the last two reported as pending rather than errors).
- Add `--quiet` so hook runs stay silent on success while failures still print the diagnostic report. `.ai/provenance.json` is now regenerated rather than reported as a conflict.
- New-project multi-repository mode is supported (it previously refused); declaring `repositoryMode: multi-repo` without `workspace.repos` is still rejected.

## 4.2.0

- Tolerate a UTF-8 BOM in every JSON file the tools read (`parseJson` in `runtime/lib.mjs`, also used for the initializer configuration and the bundled manifest). Previously a BOM written by a Windows editor produced `Unexpected token '\uFEFF'` and crashed `check`, `sync` and `scan`.
- Accept directory targets in Markdown links during `check`. A routing document that points at `rules/topics/` is legitimate; only a missing target now fails, with `Missing link target: <path>`.
- Add `.ai/decisions.md`: an append-only decision log with a verified entry format (`ADR-###` heading plus `Status:`, `Date:` and `Owner:`). `check` validates unique ids, the three required lines, the ISO date, and rejects an owner named `AI`/`assistant`/`Claude`. A project rule may set `source: ADR-###`, which is then cross-checked against the log. Fenced code blocks are ignored, so documented examples cannot be mistaken for entries.
- Generate, route and register the decision log, and expose it through a new `decision-log` capability.

## 4.1.0

- Give project-specific constraints one home: generate `.ai/rules/project/README.md` as its router, require `id` (`PR-###`) and a non-empty `source`, reject unrouted rules, and route the slot from `.ai/README.md`, `registry.json` and the capability catalog.
- Add `.ai/checks/` as a project-owned executable-check slot. `check` runs each `*.mjs` as an isolated subprocess (`--root`), accepts one JSON findings object, fails closed on non-zero/timeout/non-JSON, treats `error` as failure and `warn` as pending, and supports exact `PROJECT-CHECK` waivers. Adding a check no longer requires editing a generated tool.
- Generate `.ai/intake.md`: the twelve-domain interview and evidence checklist with per-domain prompts, the destination of each result, and the done criteria. Prompts come from `catalog.mjs` so the checklist cannot drift from the domain list.
- Describe the generated feature-first layout in `workspace.md` for new projects instead of a single `.` entry, so the introduction matches the directories actually created.
- Document that the generic topics and language baselines are an upgradeable baseline that a project rule narrows, not a file to rewrite with project specifics.

## 4.0.0

- Separate existing-project analysis from new Java/Spring initialization; preserve existing structure and provide editable feature-first directory defaults for new projects.
- Require user-defined Spring Cloud service boundaries, dependencies and data ownership; initialize separate Git roots separately.
- Bundle the 10 user-validated Kiro skills with source hashes, canonical storage and client routing. Remove alternative development workflow generation; never synthesize phase approvals.
- Add reusable Java standards, mandatory Git, optional Jira with Git fallback, and explicit new-project Git initialization. Hooks, CI, commits, push and external writes remain separate actions.
- Add editable locally declared version defaults, actual directory markers and automatic non-destructive structural checks after generation. Directory scaffolding does not generate a runnable application.
- Accept legacy configuration through normalization; refuse conflicting files and preserve customized outputs for a reviewed merge.

## 3.0.0

- Centralize global operating instructions in instructions/core.md and directory-level project introduction in instructions/workspace.md; root clients and README become navigation only.
- Stop generating parallel instructions/project.md and rules/core.md; keep detailed source/command evidence separately without discarding it.
- Register canonical instructionSources and detect leftover live legacy sources or common concrete-file references in workspace introductions.
- Explicitly apply directory responsibilities to future code; adapter examples do not define a closed implementation inventory.
- Preserve configuration schema compatibility; existing customized projects require a reviewed consolidation, not an overwrite.

## 2.0.0

- Expand baseline generation to rules, original portable workflows, module adapters, report templates, local skills and dependency-free checking tools.
- Add a stable capability catalog, explicit exclusions, machine-readable 12-domain coverage and independent structural/readiness checks.
- Include redacted staged/base/commit candidates, outgoing-history checks, JUnit test evidence verification, managed root entrypoint sync and opt-in target-local hooks.
- Reject missing/duplicate/stale/zero-executed/failed/unapproved-skipped test evidence and unsupported or inconsistent report structures.
- Preserve version-1 configuration compatibility and conflict-before-write behavior. Existing custom outputs need a reviewed upgrade merge, never a force overwrite.
- Do not enable hooks, third-party discovery, CI, production actions or business suites during initialization. A capability's inclusion is distinct from project adaptation and verified enforcement.
