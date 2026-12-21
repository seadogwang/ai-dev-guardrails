# Review / audit report

Status: unverified until evidence is recorded.

Record scope, revision, dirty worktree, modules, rule IDs, commands/environment and inspected/uninspected paths.

| Rule | File:line / symbol | Finding and evidence | Check type | Status | Recommendation |
|---|---|---|---|---|---|

Check types: structural integrity, static candidate, behavior test, browser/manual review. Report each separately.

Summarize executed, failed, skipped/approved, expected-but-missing tests and blocked dependencies. An empty scanner result is not compliance. Record exact exception and approval evidence; the author/AI cannot self-approve.

For affected cross-repository events, attach one row per independent subscription:

| Event / version | Producer repo@revision and evidence | Subscriber repo@revision and evidence | Wire code and compatibility | Effective route / binding | Executed tests or gap | Rollout order and verdict |
| --- | --- | --- | --- | --- | --- | --- |
