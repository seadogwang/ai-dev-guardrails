# GOV — Ownership, review and exceptions

Trigger: changing code, rules, tooling, client entrypoints, approval records or delivery status.

Requirements: preserve user changes and repository ownership. Keep global instructions authoritative in instructions/core.md and directory-level introduction in instructions/workspace.md; client/README entrypoints only route there. Detailed technical rules and evidence have their own scoped sources. Identify applicable stable rule IDs and distinguish observed/approved/proposed/unverified statements. Review exceptions independently with exact rule, object, fingerprint, owner, reason, approver, approval evidence and expiration. AI may prepare material but cannot approve, renew or broaden its own exception. Check rules and checker changes with positive/negative regression cases.

Evidence: diff, applicable rule routing, reproducible check output, report and approval provenance. File integrity, semantic compliance, hook installation, client loading, CI and protected merge checks are separate results.

Exceptions: existing authorized emergency procedures may apply but do not turn missing tests into passes. Do not invent team branch/release policies, mandatory extra approvals or external skill integrations.
