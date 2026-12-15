# Release and recovery workflow

This workflow describes required planning; it does not authorize deployment.

Record artifact/revision, environment, owner, applicable team approval, consumers and deployment order. Check configured suites and missing evidence, migration/cutover compatibility, backup/restore, secrets source and health criteria. Rehearse failure and recovery in an authorized environment. Record rollout/rollback commands and responsible operator before production work. After rollout reconcile durable data and monitor errors, retries and lag. Unknown production policies remain pending.

Use [release record](../templates/release.md). A local hook is bypassable; server CI and protected required checks must be enabled separately.
