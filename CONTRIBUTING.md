# Contributing

Thanks for taking the time to improve AI Dev Guardrails.

## Scope

The v1.0.0 scope, supported stacks and later milestones are described in [ROADMAP.md](ROADMAP.md). Please open an issue before starting a large change so that the scope and approach can be agreed first.

## Reporting bugs

A useful bug report includes:

- toolkit version and commit;
- operating system, Node.js version and Git version;
- the exact command or config that reproduced the issue;
- the observed result and the expected result;
- a minimal fixture, with secrets, personal data and customer data removed.

Use the issue templates under `.github/ISSUE_TEMPLATE/`.

## Development

Requirements: Git and Node.js 22. There are no npm dependencies to install.

```powershell
git clone https://github.com/seadogwang/ai-dev-guardrails.git
cd ai-dev-guardrails

node --test init.test.mjs runtime.test.mjs project.test.mjs
```

The tests use disposable temporary directories and synthetic fixtures. Do not point a test or a contribution at a real repository with uncommitted work.

## Changing rules and templates

- Reusable rules live in `templates/`. Project-specific rules belong in a generated project's `.ai/rules/project/`, not in this toolkit.
- If a change touches a rule, template or generated output, update the relevant documentation and add or adjust a regression test.
- `assets/kiro/` and `assets/prompts/` are validated, source-tracked assets. Do not silently rewrite them. A change there normally requires updating the manifest hashes, the generated entry points, the tests and the provenance notice.
- Do not add a project name, customer name, internal path, credential or personal example to a reusable template.

## Tests and evidence

- Include the commands you ran and their actual results in the pull request.
- A passing suite does not replace checking a generated project; say which checks and generated files you inspected.
- Do not change an expectation merely to make a test green without explaining the behavioural change.
- A skipped or unexecuted check must be reported as such.

## Pull requests

Keep a pull request focused on one problem. Complete the pull request template, link the related issue, and describe both the verified behaviour and anything still unverified.

## Commit style

Use Conventional Commits, following the existing history. Examples:

```text
feat: add a check for an unverified schema change
docs: describe the multi-repository workflow
fix: preserve the previous status when a retry is unresolved
```

A Chinese or English subject is acceptable. Keep the subject focused; put detail in the body.

## Conduct and security

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md), not in a public issue.

## License

By contributing, you agree that your contribution is licensed under the project's [MIT License](LICENSE). Only submit material that you have the right to contribute, and keep any required third-party attribution with it.
