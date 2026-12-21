# Installation and troubleshooting

AI Dev Guardrails is distributed through GitHub. You do not install it with npm, and you do not need an npm account.

## Before you start

- Node.js 22 or newer; Node 22 is the validated runtime and `package.json` requires `>=22`.
- Git. Generated readiness checks, hooks and CI adoption use it.
- A GitHub checkout or ZIP download.
- No Java, Maven or Python installation is required just to initialize the guardrails. The generated project's own tools and stack decide what its readiness checks need. For example, the [sample app](../samples/java-spring/README.md) needs Java 21 and Maven 3.9 to build.
- Optional tools such as Python, Playwright or Pandoc are reported by the generated tooling layer. A missing optional tool leaves the layer that needs it pending; it does not turn a check into a pass.

## Get the repository and check the environment

Download the repository with **Code → Download ZIP** and extract it, or clone it:

```sh
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails
```

Run the preflight:

```sh
node bin/ai-dev-guardrails.mjs doctor
```

`doctor` checks the Node.js version, runs `git --version` and verifies that the bundled generator assets are present. It never writes files. Use `doctor --json` when a script needs the structured result; the [scripts and CI guide](automation.md) describes the fields and exit codes.

If `doctor` fails, fix the failed line before continuing:

- **Node.js**: install Node 22 from the official Node.js site or a version manager, reopen the terminal and run `node --version`. Confirm the command that your shell runs is the version you installed.
- **Git**: install Git for Windows on Windows, Xcode Command Line Tools or Homebrew on macOS, or the Git package from your package manager on Linux. Reopen the terminal and run `git --version`.

## First initialization

Create the target first. The initializer does not create it:

```sh
mkdir example
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example
node bin/ai-dev-guardrails.mjs init --config project.example.json --target ./example --write
```

The first command is a preview. The second writes the generated standards and runs the read-only structural self-check. For an existing repository, use `existing.example.json` and point `--target` at that repository; review the preview first. Quote paths that contain spaces.

The initializer does not build an application, install hooks or CI, commit, push or contact external services. Hooks and CI remain dormant until you explicitly adopt them.

## Platform notes

### Windows

Run commands from PowerShell or Git Bash. The examples use the cross-platform `node` command:

```powershell
node bin/ai-dev-guardrails.mjs doctor --json
node bin/ai-dev-guardrails.mjs init --config project.example.json --target "D:\work\example" --write
```

- If `node` is not recognized, reopen the terminal after installation and check `Get-Command node` and `node --version`.
- Install Git for Windows if `git` is not recognized; restart the terminal afterwards.
- In Windows PowerShell, `curl` may be an alias with different behavior. Use `curl.exe` or `Invoke-RestMethod` when testing the sample endpoint, as shown in the [sample README](../samples/java-spring/README.md).
- A path with spaces must be quoted. Keep the working directory on a writable local drive rather than a restricted synchronization folder if the generator reports permission errors.

### Linux

Use your preferred version manager to select Node 22, then verify from the same shell:

```sh
node --version
git --version
node bin/ai-dev-guardrails.mjs doctor
```

- If `node --version` shows an older version, a different Node installation earlier on `PATH` or shell initialization may be winning. Check `command -v node` and your version-manager setup.
- Install Git through your distribution's package manager if it is absent.
- No `chmod` or npm install is needed to invoke the initializer with `node`; Git is still required for generated readiness and adoption steps.

### macOS

Install Node 22 with the official installer or Homebrew (`brew install node@22`), then verify that the selected version is active:

```sh
node --version
git --version
node bin/ai-dev-guardrails.mjs doctor
```

- If Git is missing, install Xcode Command Line Tools or Git through Homebrew.
- If you installed `node@22` through Homebrew and `node` resolves to another version, add the package's `bin` directory to `PATH` as Homebrew instructs, then open a new shell.
- The same Node.js and Git requirements apply on Apple Silicon and Intel Macs; use the matching installer or package.

## Troubleshooting

| Symptom | What to check and do |
| --- | --- |
| `node` not found or the version is older than 22 | Install/select Node 22, open a new terminal, and confirm `node --version`. `doctor` reports the version and requirement. |
| `git` not found | Install Git, reopen the terminal, run `git --version`, then rerun `doctor`. Git readiness and hooks depend on it. |
| `target directory does not exist` | Create the target first (`mkdir example`), then rerun the preview and `--write`. |
| `Unknown argument` or a config error | Run `--help` and match `--config` / `--target` usage. With `--json`, the error is a JSON object with `ok: false` and `errors`. |
| Existing files are left untouched | That is intentional. The initializer preserves unmanaged files and reports skipped files. Review the list; use `--upgrade` for a generated project with provenance and local edits. |
| `check --ready` reports pending items | Read the pending list: coverage, module adaptation, Git, Jira or test suites are deliberate decisions. Generation does not manufacture readiness. |
| A generated test or check command needs an uninstalled tool | Check the generated tool report or `node .ai/tools/ai.mjs doctor`. Install the tool or keep that layer pending; do not treat it as passed. |
| Hooks or CI do not run | They are not installed automatically. Review `.ai/gates/README.md` and `.ai/ci/`, then adopt them explicitly. Local hooks are bypassable; required server-side checks are a separate decision. |
| A JSON consumer sees empty output | Check the exit code. Top-level `init --json` and `doctor --json` print JSON on success or handled errors; generated `.ai/tools/ai.mjs` commands print JSON by default. Do not add `--quiet` when you need to parse success output. |
| The sample's `mvn test` fails on a fresh machine | Install Java 21 and Maven 3.9, confirm `mvn -v`, and allow Maven to resolve dependencies. The toolkit itself does not need Java or Maven to initialize. |
| Permission denied or antivirus interference | Run from a writable local directory, check folder permissions, and confirm security software is not blocking writes. Re-run the preview before writing again. |

## Where to go next

- [Getting started](getting-started.md) — initialize and inspect a generated project.
- [Scripts and CI](automation.md) — JSON output, exit codes and CI usage.
- [Sample project](../samples/java-spring/README.md) — a runnable Spring Boot example.
- [What this prevents](what-this-prevents.md) — the failure modes the checks target.
- The generated project's `.ai/tools/README.md` — command-specific checks and limits.
