# API — Contracts and schemas

Trigger: HTTP/RPC endpoints, DTOs, errors, pagination, dynamic schemas, public events, or generated documentation.

Requirements: specify method/path, identity, scope, permissions, types, precision, null/default/omitted differences, timestamps, unknown fields, errors and compatibility. Validate nested inputs at a defined boundary. Do not expose persistence entities, stack traces or raw dependency messages. Keep public error catalogs and mappings consistent. Define ordering and cursor scope; bound queries. Retain protocol names independently from language style.

Evidence: producer/consumer contract tests; parameter, permission, conflict and error-response cases; current request/response samples with synthetic data. Compare documentation against actual routes and mapping code.

Exceptions: incompatible change requires an explicit version/transition strategy. No invented endpoints, silently ignored invalid fields, or undocumented fallback to a different business object.
