# Multi-repository workspace

This workspace is a **directory of independent Git repositories**, not a monorepo and not submodules.
It is still **one development standard**: the rules, decisions and checks live once, in this `.ai`
directory, and every repository reads them from here.

## Commit ownership

- Commit a change in the repository that owns the file. Never stage a child repository's tree from
  the workspace root.
- Before claiming a change is committed, check the owning repository, not only the workspace root.
- A cross-repository change produces one commit per owning repository. Do not squash them into the
  workspace repository.

## Boundaries

- Do not add a child repository's files to the workspace repository, and do not register a gitlink
  (mode `160000`) or a submodule.
- Do not delete a child `.git` directory to flatten the workspace.
- Do not run `git init` inside a directory that already has a remote.
- The workspace `.gitignore` must keep ignoring every declared child directory.

## Rules, decisions and checks

- Rules stay in `<workspace>/.ai/`. A child repository contains only an `AGENTS.md` entry block that
  points back here; it is generated, so do not hand-edit inside the markers.
- Resolve shared paths from the workspace root, not from the shell's current directory.
- A standalone clone of a child repository will not contain this `.ai`. When snapshot distribution is enabled (`workspace.distribute: "snapshot"` or `node .ai/tools/ai.mjs sync --write --bundle`), a read-only snapshot lives under `<repo>/.ai/shared/` (checked against `snapshot-manifest.json`); otherwise report the missing workspace paths and stop changes that depend on them. Independent read-only inspection may continue.

In a standalone child checkout, run:

```sh
node .ai/shared/tools/ai.mjs check
node .ai/shared/tools/ai.mjs gate ci --base "$AI_GATE_BASE" --head "$AI_GATE_HEAD"
```

Commit the generated snapshot separately from business changes and fetch enough history to resolve the base. Set both revision variables in the child pipeline. The standalone gate checks the child checkout against the bundled policies and checkers. It requires a matching clean tracked checkout. It fails on a missing or modified snapshot file and reads checked source paths relative to the child repository. Workspace checks also compare the snapshot against the current source rules. Hashes detect drift in the copy. Protect changes to the snapshot and pipeline through review on the hosting platform.

The standalone gate covers the child repository. Workspace-wide field, HTTP and MQ checks still run from the workspace with all participating repositories and configured integration suites.

## Adding or removing a repository

1. Decide its path, role, default branch and remote with the owner; record the decision in
   `../decisions.md`.
2. Add or remove it in `.ai/project.json` under `workspace.repos`.
3. Run `node .ai/tools/ai.mjs sync --write` to refresh the entry blocks, then
   `node .ai/tools/ai.mjs check`.
4. Review `gate status` and install the local hooks in the new repository if they are expected there.
