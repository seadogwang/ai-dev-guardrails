# SEC — Identity, authorization and secrets

Trigger: authentication, authorization, scoped data, integration applications, exports, logs, or credential handling.

Requirements: define trusted identity and scope sources, including system/background principals. Reject missing or conflicting scope. Propagate applicable scope into writes, reads, joins, caches, messages, locks, and jobs; clean thread/task context. Enforce authorization server-side on the requested object, not just on a route or hidden button. Distinguish application, migration and operational privileges. Use project-approved secrets management; never embed real secrets or personal data in tests, fixtures, prompts, logs, or UI bundles.

Evidence: allowed/denied and cross-scope behavior tests, least-privilege checks, sensitive-output assertions, and relevant audit events. Static secret candidates are not proof of exposure; adjudicate without printing values.

Exceptions: platform-wide access requires an existing explicit authorization model. An offline tool or local hook cannot certify security or authorize an exception.
