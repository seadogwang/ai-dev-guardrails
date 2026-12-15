# Test design and delivery evidence

Use when a change adds behavior that must be verified, or when delivery quality is being claimed.

Establish the requirement baseline before designing anything. The original requirement states intent; the spec states what was agreed. Prefer the original where it is complete, fall back to the spec where the requirement is missing or partial, and where neither exists record that cases are inferred from implementation — a design built on code alone tests the code, including its defects, and says nothing about intent. Where the two disagree, open a traceability row; do not pick a winner silently.

Then locate the contract in actual code, schema or specification and record path:line for each rule; a rule that cannot be located is an open question for the owner, not something to invent. Rank cases by what breaks if the rule is wrong — data loss and money, then authorization, then availability, then usability — never by module or directory layout, because the file tree does not rank risk. Design each case per [test design](../rules/topics/test-design.md) and reduce parameters pairwise only where the matrix exceeds a readable size, naming the tool that produced it. Confirm the layers you claim are actually available per [tooling](../references/tooling.md); a missing browser or combinator makes that layer pending, not passed. Search the existing suites before declaring a rule uncovered, and record what the search covered, not just that nothing was found. Execute through [verification](../tools/README.md) so counts, report hashes and expected cases are recorded rather than asserted. Delivery is claimed only when the required suites executed with nonzero cases, no unapproved skips and no failures; a build that compiles is not a test result.

Use [test design](../test-design.md) as the project baseline and reusable design template. Save each concrete design beside its spec or under docs/changes/<id>/, and link it from that change's record. Preserve earlier designs and execution evidence. The current checker validates citations in the project baseline only; per-change traceability and semantic coverage require explicit review and are not automatically certified.

## Cross-service verification

Select the rows affected by this change and record each case, suite and execution command in the spec tasks or change record.

| Layer | Required evidence for affected behavior |
| --- | --- |
| Unit | Cover valid, null, blank and unknown enum input according to its declared contract. Where supported, also cover aliases, case and surrounding whitespace. Exercise downstream timeout or failure with the relevant collaborator replaced. Assert error classification, retry decisions and side effects. |
| Contract | Serialize producer data through the actual producer definition and parse it with the actual consumer definition. Cover relevant old and new payloads, routing values and rejected inputs. |
| Integration | Where affected, use the supported broker to verify duplicate delivery, retry and dead-letter policy, and assert the business effect occurs once across replays. Use the supported database family to verify enum persistence, readback, query filters and constraints. For changed Redis keys or locks, verify scope, expiry and lease behavior against the supported Redis environment. |

Use the project's unit test libraries, such as JUnit 5 and Mockito where already selected. Record infrastructure gaps as pending. The template CI gate checks static rules. Project build and test jobs supply the behavioral evidence and can be made required by the team's merge policy.

For a changed cross-table field, check actual column metadata after migrations and assert the declared reference behavior, including tenant scope and the handling of missing parents. Use the [shared field checks](../rules/topics/data.md) and report metadata failures separately from data reconciliation findings.
