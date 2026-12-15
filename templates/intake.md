# Intake checklist

Work through the twelve domains below **before** writing project rules. This is an interview and
evidence list, not a form the user must fill in one sitting.

## Rules of engagement

1. **Existing project: look first.** Inspect the real build, module ownership, authentication, write
   paths, migrations, logging, tests and deployment before asking anything. Do not infer whole-repo
   consistency from one sample.
2. **New project: ask, never invent.** Provide options and tradeoffs. An architect or an approved
   decision record supplies architecture and constraints; the AI only records them.
3. **At most three related questions per round.** Offer short choices and allow free text or "undecided".
   Never repeat a question the user already answered.
4. **Silence is not approval, and a recommendation is not a decision.** Record it as `pending`.
5. **Record as you go**, not at the end. Update the files named in the last column while the answer is
   still fresh, then re-read the next domain.

## Domains

| Domain | New project: ask | Existing project: evidence | Record in |
|---|---|---|---|
{{domainRows}}

## Where the result goes

| Kind of result | Destination |
|---|---|
| A binding constraint for this project | `.ai/rules/project/<PR-###>-<slug>.md` (see [project rules](rules/project/README.md)) |
| The decision behind a constraint | `.ai/decisions.md` as an `ADR-###` entry with status, date and a human owner |
| A decision, command or file reference used as evidence | `.ai/references/project-evidence.md` |
| Module-specific entrypoints, ownership and test discovery | `.ai/adapters/modules/` |
| Executable suites, report paths and expected cases | `.ai/verification.json` |
| The status of each domain (`confirmed` / `pending` / `conflict` / `not-applicable`) | `.ai/coverage.json` |
| An issue that can be checked automatically | `.ai/checks/<name>.mjs` (see [project checks](checks/README.md)) |

## Done when

- All twelve domains have a status, a one-line conclusion, and evidence or an explained gap.
- Every `pending` or `conflict` item names the rules that depend on it.
- Every project rule in `.ai/rules/project/` cites a real source and is linked from its router.
- `.ai/assessment.md` states `draft` while anything above is still open. Do not claim completeness
  before the work is actually complete.