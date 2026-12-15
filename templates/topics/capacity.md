# CAP — Capacity and dependency protection

Trigger: batch size, pagination, thread pools, remote calls, memory-heavy operations, retries or performance changes.

Requirements: derive budgets from actual usage and approved targets. Bound rows, payloads, concurrency, connections, timeouts and retry amplification. Use deterministic paging/checkpoints rather than unbounded full scans. Separate read and write timeout/unknown-result behavior. Respect cancellation and backpressure. Optimize without changing business semantics or scope boundaries.

Java application code uses a project-managed executor, such as a centrally configured Spring `ThreadPoolTaskExecutor`, with explicit concurrency, queue capacity, rejection and shutdown behavior. Do not create pools with `Executors.newFixedThreadPool` or `Executors.newCachedThreadPool`, or use `parallelStream()` for blocking I/O.

Evidence: realistic data shape, measured latency/throughput/resource usage, bottleneck and failure behavior, and results before/after. Record environments and datasets; do not invent numeric SLOs or inherit another project's capacity.

Exceptions: unknown capacity remains explicitly pending, with safe existing configured limits preserved. Synthetic benchmarks do not establish production capacity.
