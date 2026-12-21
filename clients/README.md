# Client recipes: Cursor and Copilot

These recipes add a thin entry point for Cursor or GitHub Copilot. They point to the canonical rules under `.ai/`; they do not copy or change those rules. The initializer's `clients` field remains `agents` and/or `claude`; these are copy-in recipes, not additional initializer values.

Vendor references, checked while adding these recipes (verify against your client version):

- [Cursor rules](https://cursor.com/docs/context/rules)
- [GitHub Copilot repository custom instructions](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions)

The destination project must already contain the generated `.ai/` tree. Generate it with the initializer first if needed.

## Cursor

Ready file: `clients/cursor/.cursor/rules/ai-dev-guardrails.mdc`.

PowerShell:

```powershell
New-Item -ItemType Directory -Force "<project>\.cursor\rules" | Out-Null
Copy-Item -Force "clients\cursor\.cursor\rules\ai-dev-guardrails.mdc" "<project>\.cursor\rules\"
```

sh:

```sh
mkdir -p "<project>/.cursor/rules"
cp "clients/cursor/.cursor/rules/ai-dev-guardrails.mdc" "<project>/.cursor/rules/"
```

The file is an always-apply project rule and follows the `.cursor/rules/*.mdc` layout. If `<project>/.cursor/rules` already exists, merge it with your own rules instead of replacing the directory. Cursor runtime loading is outside this repository's verification; verify it in your Cursor version. The generated `ai.mjs doctor` command reports client loading as unverified for the same reason.

## Copilot

Ready file: `clients/copilot/.github/copilot-instructions.md`.

PowerShell:

```powershell
New-Item -ItemType Directory -Force "<project>\.github" | Out-Null
Copy-Item -Force "clients\copilot\.github\copilot-instructions.md" "<project>\.github\"
```

sh:

```sh
mkdir -p "<project>/.github"
cp "clients/copilot/.github/copilot-instructions.md" "<project>/.github/"
```

This is the repository-wide custom-instructions file documented by GitHub Copilot. If the file already exists, merge it instead of replacing existing instructions. Copilot features on GitHub read repository instructions from the default branch; confirm which surface and branch your client uses. If your Copilot surface reads `AGENTS.md`, a project generated with `clients: ["agents"]` already has that entry.

## Verification scope

`clients.test.mjs` checks that both ready files exist at the documented paths, that the Cursor rule is always-applied, and that both recipes reference canonical `.ai` files present in the sample project. It cannot prove that a client loaded the file or that a human approved a change.
