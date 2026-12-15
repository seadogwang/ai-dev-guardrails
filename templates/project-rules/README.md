# Project rules (this project's binding constraints)

This directory is the **only** home for constraints that are specific to this project. Generic
baselines live in `../topics/`, `../backend.md`, `../frontend.md` and `../java/`; those are replaced
when the template is upgraded. Never rewrite a generic baseline with project specifics — write the
project-specific rule here and cite the baseline it narrows.

## Where the content comes from

| Project | Source of the rule | What `source` should cite |
|---|---|---|
| Existing project | Inspection of the actual implementation | A decision id (`ADR-###`) once the observation is promoted, plus `file:line` evidence in the rule body |
| New project | The architect or an approved decision record | The `ADR-###` entry in [`../../decisions.md`](../../decisions.md) |

Never invent a constraint from a directory name, a framework default, or a reference project.
If a decision is still open, record it as pending in `../../coverage.json` instead of writing a rule.

A `source` of the form `ADR-###` is cross-checked against the decision log; any other text is treated
as a free-form evidence reference and must still be specific enough to verify.

## File naming and frontmatter

One file per rule: `<id>-<slug>.md`, for example `PR-001-tenant-isolation.md`.

```markdown
---
id: PR-001
domain: identity
source: ADR-001
owner: architect-name
check: .ai/checks/migration-immutability.mjs
---
# Tenant isolation

## Trigger
Which changes this rule applies to.

## Constraint
What must hold, stated so a reviewer can decide pass or fail.

## Check or evidence
The executable check, or the behaviour test/manual evidence that proves the constraint.

## Exceptions
The legitimate exception process, or "none". An exception needs independent approval.
```

Required frontmatter fields: `id` (stable, `PR-###`, never renumbered — retire the file instead),
`domain` (one of the twelve intake domains) and `source`. Optional: `owner`, `check` (a path under
`.ai/checks/`), `review` (review period).

`domain` is what makes coverage and rules verifiable: `../../coverage.json` links this rule from that
domain's `rules` list, and `check` rejects a rule whose domain does not link it back. A domain marked
`confirmed` must either link at least one rule or declare `noConstraint: true`.

`source` may not be empty. A rule without a traceable source is an opinion, not a project standard.

## Both fields are checked against the repository

- **Citations.** Write `path/to/file.ext:LINE` — optionally followed by the quoted source text, e.g.
  ``src/main/java/com/x/ExampleService.java:9 "returns the configured limit"``. `check` verifies the path
  exists, the line is within the file, and the quote really appears on that line.
- **Symbols.** Backticked identifiers are looked up in the repository. A rule that names
  `GhostThing.phantom` fails; a rule that names a class, method or table that actually exists passes.
  This is what separates a rule derived from reading the code from a rule written from imagination.

## Routing

This README is the router. Every rule file must be linked from the table below, otherwise
`node .ai/tools/ai.mjs check` reports `Project rule not linked from its router`.

| Rule | Domain | Applies to | Source |
|---|---|---|---|
| _none yet_ | — | — | — |

## Boundaries

- Do not create empty placeholder files to look complete.
- Do not duplicate a generic baseline here; link to it and state only the narrowing.
- A rule that nobody can check and nobody can waive is documentation, not a control. Say so
  explicitly in its `Check or evidence` section.