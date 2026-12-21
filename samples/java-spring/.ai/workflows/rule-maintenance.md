# Rule and tool maintenance

1. Maintain global operating instructions only in instructions/core.md and directory-level introduction only in instructions/workspace.md. Edit task rules/adapters in their own scopes; client entrypoints and README only route, never duplicate operating bodies.
2. Maintain registry routes, capability status/reasons and coverage evidence; nothing disappears just because a profile is not selected.
3. Run `node .ai/tools/ai.mjs check`; use `--ready` only for readiness validation after evidence/adaptation is complete.
4. Preview entrypoint updates with `node .ai/tools/ai.mjs sync`, then use `--write` for authorized managed-block updates. Preserve content outside markers; unmarked existing entrypoints require manual merge.
5. When scanner/runner behavior changes, add positive and negative tests. Report static checks, candidate adjudication, business tests, hook installation and CI separately.
6. Baseline hashes record generation only. Do not restore a template over valid project customization to make `init --check` pass. Exceptions need independent approval and exact matching.

Only the validated Kiro workflow is accepted. Updating its bundled source requires explicit source/version and approval evidence; do not add another workflow-management skill or copy another project's domain rules.

## Learning from changes

For a reusable finding, record trigger, observed failure, expected behavior, scope, source evidence, owner and revalidation condition. Route business constraints to project rules and ADRs, language constraints to the applicable technical topic, and cross-project lessons to a proposed template update. Prefer a regression test for behavior; use a deterministic checker for mechanically enforceable rules. Add positive and negative fixtures when changing a checker. Do not add a global instruction for every isolated incident.

Validate adoption with a real feature, legacy defect and operational change. Record missed rules, false positives, blocked work and rework; generator tests alone do not measure development outcomes. Template upgrades must compare original baseline, local customization and new version before merging; current upgrades remain manual, never overwrite customized rules to clear drift.
