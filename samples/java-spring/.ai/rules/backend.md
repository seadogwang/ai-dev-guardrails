# Backend Rules

Applies to backend code, data access, messaging, and related contracts.

- Identify trusted identities and authorization scopes. In multi-tenant systems, propagate and validate scope across queries, writes, caches, messages, and asynchronous work. Test cross-scope rejection.
- Define input boundaries and traceable fields, error types, and compatibility policies. Do not directly expose persistence entities or internal exceptions.
- Define transaction boundaries, invariants, concurrency control, duplicate requests, and retry semantics. Asset-related changes must cover duplicates, out-of-order delivery, and failure recovery.
- Use the project's approved approach to consistency between external effects and database transactions. This template does not authorize introducing Outbox, distributed locks, or other components.
- Use the existing migration mechanism. Do not modify published migrations in place. Keep entities, migrations, and test schemas consistent.
- Distinguish mutable entities, immutable facts, and read models when designing audit fields. Use trusted actor sources; do not invent users to populate fields.
- Keep credentials, personal data, and internal stack traces out of logs and error responses. Preserve diagnostic context; do not silently swallow exceptions or interruption.
- Bound batch sizes, pagination, pools, timeouts, and retries. Choose values from capacity evidence and project configuration.
- Verify authorization, transactions, concurrency, migrations, and compatibility through behavior tests. Static matches are candidates; an empty scan is not proof of compliance.
