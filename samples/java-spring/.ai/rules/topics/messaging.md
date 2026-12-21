# MSG — Messages, jobs and consistency

Trigger: queues, event handlers, schedulers, asynchronous projections, notifications or replay.

Requirements: document envelope, business identity, scope, version, event time, correlation and causation. Define producer durability and consumer transaction/acknowledgment order using the project's approved mechanism. Distinguish permanent invalid input, normal non-match, transient failure and uncertain effects. Bound retries, define dead-letter recovery, and preserve deduplication across replay. Jobs require bounded batches, claim/lease rules, checkpoints, cancellation and crash recovery. Prevent cycles and unbounded event amplification.

Evidence: duplicate/out-of-order delivery, commit/ack failure, retry exhaustion, replay and worker crash tests. Verify real transport separately from mocks and compatibility suites. Observe backlog, age, failures and processing lag without exposing payload secrets.

Exceptions: no mandated broker or delivery technology in this generic baseline. Never promise exactly-once business effects based only on a transport setting.

Publishers and listeners reference the shared definition or approved configuration for business topics, exchanges, queues, routing keys, tags and consumer groups. Use a shared constant or typed configuration binding in listener annotations and send calls. Do not repeat a route as a string literal at call sites. Declare the project's naming convention and compatibility requirements in design. Lowercase dot-separated names such as `order.payment.completed` are an option for new names where the broker and project conventions allow them. Fixed business payloads use the public contract's DTO, record or generated type. Do not construct fixed business payloads using maps, raw JSON objects or string concatenation. Dynamic payload fields require a declared, validated schema.
