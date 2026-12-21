# What this prevents

AI coding agents can produce work that looks complete while important verification is still missing. AI Dev Guardrails targets a small set of concrete failure modes. It does not claim to make an agent correct.

The [sample app](../samples/java-spring/README.md) includes generated guardrails you can inspect; the [getting started guide](getting-started.md) explains how to initialize your own project.

## 1. "Ready" without evidence

Generated files can look finished while coverage, module adaptation or test suites are still pending. `check --ready` fails on those pending items instead of treating file generation as readiness. The sample is a subdirectory of this repository, so its generated Git-root readiness check remains deliberately pending.

## 2. Tests that look green but do not exercise the change

`verify` starts in plan mode. `verify --run` executes configured commands, requires fresh JUnit reports with real executed cases, and rejects missing expected cases, failures, stale reports and unapproved skips. Report counts still cannot prove that the expected-case list is complete; a human must review that list.

## 3. Rules and evidence drifting from the code

`check` validates local links, the capability registry, project-rule references, decision records, evidence citations and project-owned checks. A rule that points at a deleted document or a decision that no longer has its evidence fails the structural check.

## 4. A gate weakened in the same change it is supposed to guard

The generated pre-commit gate rejects a gate edit folded into a business change; gate changes must be isolated as a `GATE-CHANGE` commit. The tool also compares generated gate and CI files with their recorded baseline and reports drift. Local hooks can be bypassed; adopting the generated CI template and requiring it on the host is a separate decision.

## 5. Secret-like material or risky content leaking into commits

The candidate scanner reports the file, line, rule and fingerprint without printing the source line or the secret value. It is intentionally a limited candidate scanner, not a replacement for a dedicated secret-scanning service, framework linter, semantic review or security review.

## 6. Silent workflow and client drift

Client entry files are thin pointers to canonical instructions under `.ai/`. `check` verifies bundled skill and prompt hashes, the configured Kiro workflow and specification approval ordering. It cannot prove that an AI client actually loaded the instructions or authenticate a human approval; `doctor` lists those unverified scopes explicitly.

## What it does not prevent

The toolkit does not prove code correctness, business behavior, security, production readiness or that a human reviewed a change. It makes specific gaps visible and blockable so those judgements are attached to evidence instead of a confident summary.
