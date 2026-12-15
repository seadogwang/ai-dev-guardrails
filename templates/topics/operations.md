# OPS — Releases, recovery and observability

Trigger: runtime configuration, packaging, deployment, migration rollout, operational jobs or rollback.

Requirements: identify environment and owner, immutable artifact/revision, compatibility order, configuration/secrets source, health signals, backup/restore and recovery path. Separate local sample compose files from production topology. Database rollback may require a forward repair rather than destructive down-migration. Jobs and projections need observable lag and recoverability. Releases and production writes require the user's applicable authorization, not a generated checklist alone.

Evidence: reproducible build, rollout and failure rehearsal in an authorized environment, migration/cutover reconciliation, restore evidence and explicit unverified dependencies. Record who can act and how to stop or recover.

Exceptions: absent production/SLO/release policies remain pending. Local hooks, scripts or documentation do not establish CI, branch protection, high availability or production readiness.
