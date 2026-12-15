# Tooling prerequisites

Nothing here is installed by generation. These are the executables a project must provide before it can produce the evidence it claims. A layer whose tool is absent is **pending**, never passed — an unavailable browser does not make a UI test pass, and a missing combinator does not make a hand-picked subset pairwise.

## By evidence layer

| Layer | Tool | Used for | When absent |
| ----- | ---- | -------- | ----------- |
| Build and unit | JDK/Maven, Node, Python — whichever the project uses | compiling and running unit suites | the suite cannot run; record it as blocked, not as passing |
| Integration | same runner plus a real database or container runtime | persistence, transaction and messaging boundaries | in-memory substitutes do not prove real-engine behavior; say so explicitly |
| Combination reduction | Microsoft PICT (`pict`) or the `pypict` Python binding | pairwise reduction over parameters that multiply past a readable matrix | reduce by hand, record the model and constraints, and do not call the result pairwise |
| UI and end-to-end | Playwright plus its browser binaries | real browser navigation, input, rendering and screenshot evidence | HTTP calls against the same endpoint are not UI tests; report the layer as unexercised |
| Requirement intake | a way to read the format the requirement arrives in — Markdown directly, `pandoc` for docx/pdf, `python-docx` for Word | turning a requirement document into citable lines | if the format cannot be read, ask for a Markdown copy rather than summarizing from memory |
| Prototype intake | nothing to install; the model must be able to view images | deriving UI cases from mockups and screenshots | cases that could not be derived from a prototype must say so, not guess the layout |

## Install

```bash
# PICT (Microsoft) — Windows: download the release, put pict.exe on PATH
# or the portable Python binding:
pip install pypict

# Playwright with a pinned browser build
npm install -D @playwright/test
npx playwright install --with-deps chromium

# Requirement-format readers
pip install python-docx          # .docx
# pandoc: https://pandoc.org/installing.html   # .docx/.pdf -> markdown
```

Pin versions in the project's own manifest. This page records the expectation; it is not a lockfile.

## Rules

- Name the tool in the suite configuration, so a missing tool is a diagnosable pending item instead of a mystery failure.
- Never substitute a different tool and keep the claim. A headless HTTP client is not a browser; a hand-picked combination table is not pairwise.
- Never let a missing tool downgrade into "not applicable" without a reason a reviewer can check.
- A browser test needs a pinned browser build. "Latest Chrome" is not a reproducible environment.
- Reading a requirement document is evidence gathering: cite the line you read, not the impression you formed.