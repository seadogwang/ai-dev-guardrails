# Project checks

Project-owned executable checks live here. `node .ai/tools/ai.mjs check` runs every `*.mjs` file in
this directory, so a new constraint can be enforced **without editing the generated tools**.

## Contract

A check is a Node script at `.ai/checks/<name>.mjs`. The runner executes it as:

```text
node .ai/checks/<name>.mjs --root <absolute project root> [--files <a;b;c>]
```

with the working directory set to the project root. `--files` lists the repository-relative paths a gate
has in scope: the staged paths at commit time, and at push time every file an outgoing commit touched.
A check that can scope itself should do so: otherwise a legacy finding in an untouched file blocks every commit.
Checks that ignore `--files` simply scan the whole project — acceptable for `check`, wrong for a gate. The script must exit `0` and print **one JSON
object** to stdout:

```json
{ "findings": [ { "file": "src/main/resources/db/migration/V1__init.sql", "line": 3, "severity": "error", "message": "Published migration was modified" } ] }
```

A bare array is also accepted. `file` and `line` are optional; `message` is required.

- `severity` defaults to `error`. `error` fails `check`; `warn` is reported as pending and only
  fails `check --ready`.
- A non-zero exit, a timeout (120 s), or non-JSON output fails `check`. stdout/stderr are not echoed
  because they may contain credentials; only your `message` is shown.
- Keep checks deterministic and offline. Do not fetch, install, delete reports, or rewrite source.
- The runner passes a file list at pre-commit and pre-push, but never staged content: a check inspects the worktree itself. Deletion-only pushes run no project checks. Staged
  blob scanning stays in `ai.mjs scan`.

## Minimal example

```js
#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[process.argv.indexOf('--root') + 1] ?? process.cwd();
const dir = path.join(root, 'src/main/resources/db/migration');
const findings = [];
if (fs.existsSync(dir)) {
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.')) continue; // ignore generated .gitkeep markers
    if (!/^V\d+(?:\.\d+)?__/.test(name)) {
      findings.push({ file: `src/main/resources/db/migration/${name}`, message: 'Migration name must match V<n>__<slug>' });
    }
  }
}
console.log(JSON.stringify({ findings }));
```

## Waiving a finding

Only exact, independently approved exceptions apply. An exception with:

- `rule`: `PROJECT-CHECK`
- `object`: the check path, e.g. `.ai/checks/migration-immutability.mjs`
- `fingerprint`: the SHA-256 of `<file>:<line>:<message>` (line is `0` when absent)

downgrades that single finding. Renaming the file or changing the message requires a new exception.
See [gates](../gates/README.md).

## Boundaries

A check proves only what it implements. Its absence is not compliance, and a passing run is not
business acceptance. Record what each check covers in the project rule it enforces.
