# TX — Transactions, precision, concurrency and idempotency

Trigger: monetary/asset/statistical changes, commands, retries, multi-row writes, or state transitions.

Requirements: state invariants, transaction boundary, lock order, isolation assumptions and unique business key. Use exact numeric arithmetic for exact quantities and explicit precision/rounding. Define effective and expiration boundaries with an explicit clock/time zone. Duplicate requests and messages must not duplicate effects; the same key with different content must conflict. An uncertain remote write result is not permission to repeat it with a new key. Preserve original facts through linked corrections and reconciliation; projections must remain rebuildable.

Evidence: duplicate, concurrent, rollback, out-of-order, partial failure and time-boundary tests. Verify durable state, not just returned status. Define which facts remain valid when async work is delayed.

Exceptions: eventual consistency is valid only with explicit ownership, durable recovery, observable lag and a correct interim query policy. Do not introduce distributed locks or an outbox merely because a template mentions them; use approved mechanisms.
