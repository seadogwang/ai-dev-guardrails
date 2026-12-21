# Third-party verification recipes

These are optional, project-level recipes for Java/Spring repositories governed by AI Dev Guardrails. They are not part of the Node-only core, are not installed by generation and are not run by this repository's CI. Each target project decides whether a tool is worth its runtime, infrastructure and review cost.

External tools can add useful evidence, but they do not replace the guardrails workflow or human decisions. A ready-made tool still needs a pinned version, a scope, an isolated environment, a report adapter and a rule for when it blocks a change.

## Where each tool fits

| Tool | Good target | Output and guardrails fit | Recommendation |
| --- | --- | --- | --- |
| PMD CPD | Copy-paste detection in Java | CPD reports are not JUnit; run as a separate CI job or artifact | Start here, advisory first. It finds similar fragments, not semantically equivalent rewrites. |
| PIT | Mutation testing on selected core modules | PIT XML/HTML is not JUnit; run on a schedule or manually | Add later for high-value modules. Runtime and test cost are high. |
| Pact | HTTP and message contract tests | Pact JVM tests can run under JUnit and produce Surefire reports | Start with one important message link. Broker delivery, ack, retries and idempotency still need integration tests. |
| Schemathesis | OpenAPI/GraphQL property-based API tests | Needs a schema and a test environment; JUnit output depends on the pinned version and CLI support | After OpenAPI is stable. Test environment only; the tool can send writes. |
| repo-drift | Shared contract artifact drift (OpenAPI, JSON Schema and similar) | Overlaps cross-repository contract checks; the vendor notes a Beta release and LLM-assisted `init`/`discover` | Evaluate privacy, licensing and overlap before adopting. Not a default. |

Tools aimed at a different stack or with unclear provenance should not be added merely to fill a gap. For Java quality checks, PMD CPD, PIT and a maintained general analyzer such as OpenGrep are more relevant starting points.

## How results connect to the guardrails

The generated project's `verify` command executes configured commands and reads **fresh JUnit XML reports**, expected case IDs and discovery evidence from `.ai/verification.json`. It is not a generic parser for every quality tool.

- Use `.ai/verification.json` for tests that already run as JUnit-producing tests, such as Pact provider tests (and Schemathesis if your pinned version and runner emit JUnit).
- CPD and PIT reports normally stay in their own CI jobs/artifacts. If you want them in `verify`, add and test a report adapter first; do not relabel CPD or PIT output as JUnit.
- Project-specific Node checks belong in `.ai/checks/`. Maven/Java tool orchestration does not belong in the Node-only guardrails core.
- Generated `.ai/ci` files are dormant templates. Adopting one is a project decision.

The [scripts and CI guide](../../docs/automation.md) covers JSON output, exit codes and the `verify` contract. The generated `.ai/tools/README.md` explains the exact verification schema in that project.

## PMD CPD

Use CPD to make copy-paste candidates visible and then baseline them. It does not prove that two differently written implementations are independent, so it is a review aid rather than a semantic-duplication oracle.

Pin the Maven plugin version in the project (the property below is an example placeholder):

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-pmd-plugin</artifactId>
  <version>${pmd.plugin.version}</version>
  <configuration>
    <minimumTokens>50</minimumTokens>
    <failOnViolation>false</failOnViolation>
  </configuration>
</plugin>
```

CPD uses the project's configured source encoding. If a project needs an explicit override, set the plugin's read-only encoding property with `-Dencoding=UTF-8` rather than adding an encoding element to this configuration.

Then run the CPD goal in CI. With `failOnViolation` set to `false`, `cpd-check` reports the baseline without failing the build while duplicates remain. Switch it to `true` only after the existing baseline is reviewed and the token threshold is agreed.

```sh
mvn -B -ntp pmd:cpd-check
```

## PIT

PIT mutates core code and runs tests against each mutant. It is strongest when limited to modules whose tests and behavior are well understood. Do not run it on every pull request for the whole repository.

The package names below are placeholders; point them at the selected core module and its tests:

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version>${pitest.plugin.version}</version>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version>${pitest.junit5.version}</version>
    </dependency>
  </dependencies>
  <configuration>
    <targetClasses><param>com.example.core.*</param></targetClasses>
    <targetTests><param>com.example.core.*Test</param></targetTests>
    <outputFormats><value>XML</value><value>HTML</value></outputFormats>
  </configuration>
</plugin>
```

JUnit 5 projects need the `pitest-junit5-plugin` dependency shown above; JUnit 4 projects can remove it. Pin both versions.

Run it manually or on a schedule after compiling the tests:

```sh
mvn -B -ntp test-compile org.pitest:pitest-maven:mutationCoverage
```

On a clean checkout, invoking only the mutation goal can fail with `No mutations found` because the module has not been compiled yet. Either include `test-compile` as shown or bind PIT to a lifecycle phase after test compilation.

Treat surviving mutants as review questions. The tool has no idea which business behavior the test cases must preserve, and a clean mutation report cannot certify that a requirement was understood.

## Pact

Use Pact for runtime consumer/provider expectations. Keep one contract test per important interaction; message contracts can describe the message, but the broker's delivery semantics are tested separately.

A minimal JUnit 5 message-contract setup uses the test dependencies `au.com.dius.pact.consumer:junit5` and `au.com.dius.pact.provider:junit5` (pin one version, for example 4.7.7). Consumer tests use `PactConsumerTestExt` with `ProviderType.ASYNCH` and write pacts to `target/pacts`; provider verification runs afterwards with `MessageTestTarget` and `@PactFolder("target/pacts")`, or against a broker. The provider handler must build the message with the real producer serializer/builder and use the same ISO-8601 time settings as production; hand-written JSON or a different timestamp format can make the contract verify the wrong thing.

Pact JVM tests usually run under Maven/Surefire and therefore produce JUnit reports. After the tests are stable, register a suite in `.ai/verification.json` with the real command, report directory, reviewed `expectedCases` and `discoveryEvidence`. The report must be fresh and the expected cases must be reviewed; do not copy case IDs blindly from a previous run. `verify --run --inventory` can help record an observed baseline only after a real run.

Pact Broker or a shared pact repository may add infrastructure and access control. Start with one message link, run the provider verification against an isolated test environment, and keep transport-level tests for retries, ack, dead-lettering and idempotency.

## Schemathesis

Schemathesis exercises an API from its schema and generates inputs that ordinary example-based tests may miss. It requires a real OpenAPI or GraphQL schema and a running test environment. It may create or update data, so never point it at production and clean up test records.

Command-line options vary between major versions. Pin the version and consult the current documentation before using the example:

```sh
schemathesis run "$OPENAPI_URL" --checks all --junit-xml reports/schemathesis.xml
```

If the generated cases are dynamic, a stable `expectedCases` list for `verify` may not be available. In that case keep Schemathesis as a separate CI job and review its report; if it emits JUnit, check that the chosen cases are deterministic enough to be reviewed and recorded.

## repo-drift

The vendor describes a Beta release. The `check` command is described as not using AI, while `init` and `discover` can send analysis content to a large language model. Treat that as a data-governance decision first: confirm company policy, licence, approved endpoints and repository scope before running it on private source.

Its shared-contract drift check overlaps with the cross-repository checks already available through AI Contract Kit and the guardrails contract workflow. Evaluate whether it covers artifact formats those checks do not, and do not add it as a second unchecked source of truth.

## Adopt incrementally

1. Add PMD CPD as an advisory report, establish its baseline, then decide whether findings block.
2. Add PIT only for selected core modules on a schedule or manual run.
3. Add Pact for one important message link, then use JUnit evidence through `verify`.
4. Add Schemathesis after an OpenAPI contract is stable and a disposable test environment exists.
5. Evaluate repo-drift only after privacy, licence and overlap review.

The [CI reference](github-actions.example.yml) shows the workflow shape. It is a starting point, not an active workflow: copy it into a target Java repository, pin the plugin and action versions, and enable the optional jobs only when their configuration exists.

## Relationship to AI Contract Kit

AI Contract Kit is a static cross-repository scanner for contracts, fields and lineage. PMD CPD and PIT analyze the Java repository's code and tests; Pact and Schemathesis exercise runtime behavior; repo-drift compares shared artifacts. These tools complement the static picture and should not be used as a substitute for it. In particular, Pact message tests describe payload contracts, while AI Contract Kit's topic, consumer-group and route inventory describes the code-level wiring.
