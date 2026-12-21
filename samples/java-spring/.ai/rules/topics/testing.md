# TEST — Discovery and truthful verification

Trigger: selecting tests, claiming readiness, changing test/build configuration, or evaluating reports.

Requirements: map changed behavior to required suites and actual discovery rules. Distinguish compile/build, unit, integration, contract, browser and live-dependency checks. Require nonzero executed tests, no failures, no unapproved skips, and evidence that expected cases ran. Fresh reports must belong to the command/environment being claimed. Mocks, embedded services and different database engines do not prove real infrastructure behavior. Never delete assertions, widen exclusions or swallow startup failures to claim success.

Evidence: command, cwd, revision, dirty-worktree state, environment, timestamps, discovered/expected cases, counts, report hashes and remaining gaps. Generated verification configuration is deliberately empty until a project adapter configures executable argv and report paths. Build success alone is not test or UI acceptance.

Exceptions: inapplicable suites require reason; blocked suites remain unverified. Approved exact skip exceptions are recorded separately and reported, never counted as passes. No coverage percentage is assumed.
