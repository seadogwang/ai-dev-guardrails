# Security Policy

## Supported versions

Security fixes are considered for the current 1.x line.

## Reporting a vulnerability

Do not report a vulnerability in a public issue.

Use GitHub's private vulnerability reporting for this repository:

<https://github.com/seadogwang/ai-dev-guardrails/security/advisories/new>

If that form is unavailable, contact the maintainer privately through GitHub and describe the issue without publishing exploit details.

Please include:

- affected version and commit;
- the impact and the conditions required to trigger it;
- a minimal reproduction using synthetic data;
- any suggested mitigation.

Never include a real token, credential, customer record or personal data in a report. If a live secret may have been exposed, revoke it first.

## Scope and limits

AI Dev Guardrails is a repository-level rules and checking toolkit. Its checks are not a sandbox, a secret-scanning guarantee or a replacement for code review, dependency review or secure deployment. Reports about a check that can be bypassed, a rule that silently fails open, an information leak in output, or a generated file that escapes its target are relevant.

This project does not run hosted services and does not ask for production credentials. Initialization does not install Git hooks, enable CI or call external systems unless a caller explicitly performs that separate step.

## Disclosure

The maintainer will coordinate a fix and disclosure with the reporter. Please allow time for a fix before publishing details.
