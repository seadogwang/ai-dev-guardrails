# Directory plan

Mode: new; type: spring-boot. Feature-first directory recommendation; defaults apply unless the user supplies changes. This initializes directories and guidelines, not a runnable application or a build manifest.

- docs/design
- docs/operations
- docs/requirements
- docs/testing
- src/main/java/com/example/sample/modules/greeting/api
- src/main/java/com/example/sample/modules/greeting/application
- src/main/java/com/example/sample/modules/greeting/domain
- src/main/java/com/example/sample/modules/greeting/infrastructure
- src/main/java/com/example/sample/shared/config
- src/main/java/com/example/sample/shared/error
- src/main/java/com/example/sample/shared/security
- src/main/resources/db/migration
- src/test/java/com/example/sample
- src/test/resources

Service design:
- Not configured; do not infer approval.

Sample feature names are replaceable directory suggestions, not invented business requirements. All future implementation under these directories inherits the project rules.
