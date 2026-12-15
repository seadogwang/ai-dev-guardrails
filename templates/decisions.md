# Decision log

Every constraint in this project was decided by someone. This file records **who decided, when, why,
and what was rejected**. Project rules cite a decision here; a rule with neither a decision nor
inspection evidence is an opinion, not a standard.

The AI may draft entries and must keep them factual. The AI never marks a decision `accepted`,
`superseded` or `rejected` on its own: that requires the named human owner.

## When to write an entry

- A new project's scope boundary, stack, module layout or repository layout is first set.
- An existing project's observed behaviour is being promoted into a mandatory rule.
- A previous decision is replaced or dropped.
- A limitation, waiver or accepted risk is being made permanent.

## Format

One section per decision, in ascending order. Each section uses a level-2 heading and must contain
these three lines, because `node .ai/tools/ai.mjs check` verifies them:

- `- Status:` one of `proposed`, `accepted`, `superseded`, `rejected`
- `- Date:` `YYYY-MM-DD`
- `- Owner:` the human accountable for it — never `AI`, `assistant` or `Claude`

Recommended additional lines: `Context`, `Decision`, `Alternatives considered`, `Consequences`, and
`Rules` (the project-rule ids produced by this decision).

```markdown
## ADR-001 — Brand isolation comes from the authenticated context

- Status: accepted
- Date: 2026-11-09
- Owner: architect
- Context: three brands share one deployment and request bodies are user-controlled.
- Decision: `brand_id` is resolved from the authenticated context only.
- Alternatives considered: `brand_id` in the request body (rejected — privilege escalation);
  one deployment per brand (rejected — cost).
- Consequences: every statement touching brand-scoped tables must carry it; cross-brand rejection
  tests are required per endpoint.
- Rules: PR-001
```

## Entries

None yet. Write the first decision before writing a project rule that depends on it.