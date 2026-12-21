# Example Guardrails Sample workspace

Repository mode: single

## Directory responsibilities
- ./: Spring Boot monolith; organize business modules by feature

## Generated layout
- src/main/java/com/example/sample/modules/<feature>/{api,application,domain,infrastructure}/: one business feature per package
- src/main/java/com/example/sample/shared/{config,error,security}/: shared configuration, error mapping and security
- src/main/resources/db/migration/: versioned database migrations, additive only
- src/test/java/com/example/sample/: unit and integration tests
- docs/{requirements,design,testing,operations}/: project documentation

## Technology and architecture
- Java 21; Spring Boot 3.4.1; Maven 3.9.6
- Database suggestion: postgresql 16; persistence suggestion: mybatis

## Continued development
The directory responsibilities apply to existing and future implementation. This overview is not an inventory of current files or an allowlist of implementations. Discover the current code when a task starts. Detailed evidence, commands and accepted decisions are maintained outside this directory-level introduction.
