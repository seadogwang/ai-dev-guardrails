# Change record

Status: draft. Record task, revision and existing worktree changes.

## Scope and acceptance
Describe scenarios, non-goals, rule IDs, invariants and acceptance criteria.

## Design and tasks
Record ownership, contracts, data, compatibility, failure recovery, migration and verifiable steps.

For changes subject to pre-edit confirmation, list the files and purpose, affected contracts or the absence of contract changes, risks, planned checks, and the actual approval reference. Record material scope changes before the affected edits.

## Decisions and gaps
Separate approved, proposed and pending items with source evidence.

## Validation and review
Record commands, environment, counts, artifacts, browser/manual evidence, remaining risks and actual approval references.

## Admission and risk
Record category (feature / defect / non-behavior / emergency), impact, applicable rules, spec or defect link, actual authorization references and blocking questions. For Kiro implementation, record the three generated/approved stage states checked before work. For emergency work, cite existing policy, operator, recovery conditions and follow-up owner/deadline.

## Acceptance traceability
| Acceptance ID | Requirement or defect source | Case ID | Test implementation | Execution evidence | Result / gap |
| --- | --- | --- | --- | --- | --- |

Keep this table per change. Every required acceptance criterion needs a case or an explicit gap; every claimed passing case needs execution evidence. Link command, cwd, revision, dirty-worktree state, environment, timestamps and report hashes. Re-run affected verification after changes; old reports do not establish the current result. Human review judges semantic coverage; reference validation alone does not.

## Legacy debt and learning
Separate pre-existing debt from new findings. Record disposition, owner and remaining risk. Link any regression test, project rule, ADR or checker added from this change; do not promote one project's business rule into the global baseline without evidence of broader applicability.
