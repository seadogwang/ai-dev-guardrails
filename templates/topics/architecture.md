# ARCH — Architecture and module boundaries

Trigger: changing a module, dependency, service, aggregate, or ownership boundary.

Requirements: locate the actual configuration owner and runtime writer. Use existing seams; separate protocol handling, business invariants, and persistence without adding empty layers. Shared libraries hold contracts and reusable mechanisms, not another service's private implementation. Record domain terms, state transitions, dependency direction, and compatibility before moving ownership. A shared database is not permission for arbitrary writers.

Evidence: affected-module map, callers, write paths, dependency/build results, and behavior tests for changed boundaries. Document observed implementation separately from approved target architecture in project facts and module adapters.

Exceptions: a documented compatibility bridge may remain with owner and removal condition. Do not silently select a disputed architecture or invent service names.
