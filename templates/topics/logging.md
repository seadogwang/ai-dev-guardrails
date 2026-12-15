# LOG — Logging and exception handling

Trigger: logs, throw/catch, error mapping, dependency calls, worker failures or trace propagation.

Requirements: use the existing structured logging abstraction and parameterized messages. Do not log complete requests, tokens, personal values, SQL bindings or raw exception messages. Retain safe identifiers and approved diagnostic fields; preserve cause information through a safe formatter. Classify errors by type/code, not text matching. Log a stack at the final responsible boundary, avoiding repeated catch-log-rethrow. Never swallow unexpected errors; intentional ignores need narrow types and reasons. Preserve cancellation/interruption semantics. Scope and trace context must be established and cleared by controlled infrastructure.

Evidence: assert actual output redaction, public errors, trace continuity, retry classification and interruption/cancellation behavior. `scan` only finds a small set of textual candidates; it cannot prove complete compliance or safety.

Exceptions: library/startup boundaries may adapt errors with documented rationale. A scanner suppression must be exact and reviewed; broad directory waivers are not acceptable.
