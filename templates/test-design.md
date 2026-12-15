# Test design

Status: pending

Completing this document means replacing `pending` and citing evidence. A design that declares completion without resolvable citations is a claim, and the checker rejects it as one. Leave it pending until the rules below are traceable.

## Scope

Which behavior this design covers, at which layer, and what is deliberately excluded.

## Requirement baseline

Testing has two possible inputs and they are not interchangeable: the **original requirement** states what the business asked for, the **spec** states what was agreed to build. Cases derived only from the spec test the agreement, not the intent, and cannot detect a requirement the spec dropped.

| Source | Path | Authority | Why |
| ------ | ---- | --------- | --- |
| Original requirement | `path/to/requirement.md` or `docs/prototype/login.png` | binding / reference / superseded | |
| Spec | `.kiro/specs/<name>/requirements.md` | binding / reference / superseded | |

Resolve the baseline in this order, and record which case applied:

1. Both present and consistent — both bind; the original wins on intent, the spec wins on scope.
2. Original complete, spec narrowed it — the original binds; the narrowing becomes a gap row, not a silent acceptance.
3. Original missing or incomplete — the spec binds; every unanswerable question becomes an open question, never an assumption.
4. Neither present — cases can only be inferred from implementation. Declare that state in this section and mark every rule `inferred`; an inferred design records current behavior, including its defects, and proves nothing about intent.

## Rules

| ID | Rule | Requirement | Evidence | Failure cost |
| -- | ---- | ----------- | -------- | ------------ |
| R1 | | REQ-1 / spec §2 / inferred | path/to/file.ext:LINE `quoted source text` | |

Every row needs a citation that resolves to a real file, a real line and text actually on that line. A rule without evidence is not a rule; move it to open questions. A rule whose requirement is `inferred` cannot raise the design above pending.

## Traceability

| Requirement | Original | Spec | Implementation | Case | Gap class |
| ----------- | -------- | ---- | -------------- | ---- | --------- |
| REQ-1 | `docs/req.md:12 "原文"` | `.kiro/specs/x/requirements.md:8 "条款"` | `src/.../Foo.java:44 "..."` | T-01 | none |

Gap classes, because they send the fix to different owners:

- `none` — requirement, spec and implementation agree.
- `spec-narrowed` — the spec dropped detail the requirement has; owner is whoever wrote the spec.
- `implementation-drift` — code does not match either source; owner is the implementer.
- `requirement-missing` — the spec added something the original never asked for; owner is product.
- `requirement-stale` — the original was superseded; owner is the requirement author.
- `inferred-from-code` — no requirement or spec; the code is the only source.

## Coverage gaps

| Rule | Gap | How verified | Severity |
| ---- | --- | ------------ | -------- |
| | | | |

State the search that proved the absence — the paths searched, the terms used and what the search would have missed. Absence of a matching test name is not absence of coverage, and absence of coverage is not absence of a test.

## Cases

| ID | Rule | Input or action | Expected outcome | Layer | Priority |
| -- | ---- | --------------- | ---------------- | ----- | -------- |
| | | | | unit / integration / e2e | high / medium / low |

Priority reflects the failure cost of the rule, not the difficulty of writing the case.

## UI cases from prototypes

When a prototype or mockup exists, it is the specification for layout, states and interaction order — cite it as a bare path, for example `docs/prototype/login.png`, because an image has no line to point at. Record for each UI case what the image shows and which element it belongs to.

A UI case must not rest on a layout nobody supplied. When no prototype exists, say which UI cases were skipped rather than inventing an expected layout from the implementation you are supposed to be testing.

## Combination model

When parameters were reduced pairwise, record the model, its constraints and the resulting case count, and name the tool that produced it. When combinations were not reduced, say why the matrix stays readable.

## Open questions

Rules that could not be settled from evidence, each with the owner who must answer. A design with no open questions on a system derived by reading source has probably not looked hard enough.

## Execution

Which suites ran, at which revision, with which counts, and which layers remain unexercised. Name the tools that were available. Point at the verification output rather than copying numbers that will drift away from it.