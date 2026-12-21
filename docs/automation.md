# Scripts and CI

AI Dev Guardrails is a local file generator. Initialization and `doctor` do not call external services; `verify --run` executes project-configured commands, which may be arbitrary. The JSON modes below are intended for scripts and CI; exit codes are part of the interface.

## Initializer JSON

```sh
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write --json > init.json
```

The command writes one JSON object to stdout. It intentionally omits generated file bodies, so inspect the target directory for file content. The top-level fields are:

| Field | Meaning |
| --- | --- |
| `schemaVersion` | JSON schema version, currently `1` |
| `tool`, `version`, `command` | `ai-dev-guardrails`, package version and `init` |
| `ok` | `false` for a failed write self-check or command error; otherwise `true` |
| `action` | `preview`, `write` or `check` |
| `upgradeRequested` | Whether `--upgrade` was requested |
| `mode` | `new` or `existing` from the configuration |
| `target` | Resolved target directory |
| `files` | Array of `{ path, state }` entries; no file contents |
| `skipped` | Files left untouched; always an array |
| `directories` | Directory-plan entries when the initializer produced one |
| `upgradeReport` | Optional upgrade report with replaced/kept files and preserved conflicts |
| `validation` | Write self-check report; present for `--write` |
| `tooling` | Tool prerequisite report; present for `--write` |
| `errors` | Empty on success |

Preview and check results have `ok: true` when the command completes; that is not a readiness claim. A missing required tool is reported in `tooling.missingRequired` and follows the same rule as the human output: a layer whose tool is absent cannot produce its evidence. When `--json` is present and an argument or configuration error occurs, the command prints a single JSON error object to stdout and exits with code `1`:

```json
{
  "schemaVersion": 1,
  "tool": "ai-dev-guardrails",
  "version": "1.0.0",
  "command": "init",
  "ok": false,
  "errors": ["Usage: ai-dev-guardrails init --config <path> --target <existing-directory> ..."]
}
```

The initializer's exit code is `0` for a successful preview/check/write and `1` for an error or failed self-check. If the process crashes before writing JSON, rely on the nonzero exit code rather than assuming stdout is valid JSON.

## Environment doctor

```sh
node bin/ai-dev-guardrails.mjs doctor --json
```

This preflight checks the Node.js runtime against `engines.node`, invokes `git --version`, and verifies that the bundled generator assets are present. It never writes files. The JSON result contains `ok`, `node`, `git`, `bundle`, `platform` and `errors`; its `schemaVersion` is `1`. The command exits `1` when Node, Git or the bundle fails a check.

Once a project is generated, its own `node .ai/tools/ai.mjs doctor` adds repository-specific diagnostics: hook configuration, integrity checks and tool prerequisites. It reports client loading, CI and branch protection as unverified because the local tool cannot prove those external states.

## Generated project commands

Generated `.ai/tools/ai.mjs` commands emit JSON by default, including `check`, `doctor`, `scan`, `verify` and `gate` reports. That JSON is the report itself; there is no separate `--json` switch for those commands.

- A report whose `ok` is `false` exits with code `1`.
- Invalid invocation is written to stderr and exits with code `2`.
- `--quiet` suppresses output on success for hook use; do not combine it with a parser that expects JSON.
- `verify` is plan-only until `--run` is passed. `check --ready` fails while coverage, adaptations or configured suites remain pending.

Use the generated project's `.ai/tools/README.md` for command-specific fields and limitations.

## CI example

This example checks the environment, initializes a target, parses the initializer's `ok`, and runs the generated structural check. It is intentionally strict; `check --ready` is expected to fail until the project confirms its coverage and verification decisions.

```sh
set -e
mkdir example
node bin/ai-dev-guardrails.mjs doctor --json > doctor.json
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write --json > init.json
node -e "const fs=require('node:fs'); const result=JSON.parse(fs.readFileSync('init.json','utf8')); process.exit(result.ok ? 0 : 1)"
cd example
node .ai/tools/ai.mjs check
```

Commit generated files only after reviewing the preview or diff and the self-check/pending output. JSON output does not replace reviewing the generated rules, configuration and evidence.

For optional external checks whose output is not JUnit, and for the recommended order of PMD CPD, PIT, Pact and Schemathesis adoption, see [third-party verification recipes](../recipes/verification/README.md).
