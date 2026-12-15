# Selecting Language Standards

Current scope: new-project standards are Java/Spring only. Other language references below are for analyzing existing mixed-language projects or future extension, not an implemented new-project starter. Preserve observed conventions; do not inject Java defaults into existing projects.

Read this reference after identifying the languages and before drafting project-specific style rules. These are candidate sources, not automatically adopted policies. Sources were checked on 2026-11-04; resolve an exact edition, revision, or retrieval date when adopting them.

| Language | Candidate primary source | Scope and adaptation |
|---|---|---|
| Java | [Alibaba P3C](https://github.com/alibaba/p3c), [English guidelines](https://alibaba.github.io/Alibaba-Java-Coding-Guidelines/) | Naming, programming practices, and layering guidance. The repository identifies the Huangshan edition dated 2022-02-03; do not assume its older English/gitbook materials match that edition. Select applicable rules for the actual JDK, framework, and database. |
| Python | [PEP 8](https://peps.python.org/pep-0008/) | Code style and naming; preserve justified existing conventions and compatibility. |
| JavaScript / TypeScript | [typescript-eslint formatting guidance](https://typescript-eslint.io/users/what-about-formatting/) | Distinguish linting from formatting; this source recommends a dedicated formatter such as Prettier or dprint. Choose a concrete project preset instead of claiming a single official universal JS/TS style. |
| Go | [Effective Go](https://go.dev/doc/effective_go) | Idiomatic naming and formatting with gofmt. Supplement older guidance with documentation for the project's Go version. |
| Rust | [Rust Style Guide](https://doc.rust-lang.org/style-guide/), [rustfmt](https://github.com/rust-lang/rustfmt) | Formatting and style; record toolchain and applicable style edition. |
| C# | [Microsoft C# conventions](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/coding-style/coding-conventions) | Microsoft sample/documentation conventions as a starting point, not a mandatory language standard. |
| Kotlin | [Kotlin coding conventions](https://kotlinlang.org/docs/coding-conventions.html) | Official naming, layout, and idioms; account for mixed Java/Kotlin source organization. |
| Swift | [Swift API Design Guidelines](https://www.swift.org/documentation/api-design-guidelines/) | Names and semantics of Swift programmatic APIs; this is not an HTTP routing standard. |
| C++ | [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) | Design, interfaces, resource management, and safety. Separately choose formatting conventions and record the C++ version. |

## Adoption procedure

1. Inspect existing formatter, linter, compiler, and framework configuration. Record language versions per module in mixed-language repositories.
2. For new projects, offer an appropriate baseline and explain the meaningful choices. For existing projects, preserve approved conventions and identify disagreements with candidate sources.
3. Record source, edition/revision, selected topics, deviations, and adoption evidence in assessment.md. A source's “mandatory” label does not itself establish project approval.
4. Write concise, actionable project rules with links and relevant source sections; do not copy entire handbooks. Preserve licensing and attribution when incorporating material.
5. Generate only applicable `.ai/rules/project/<language>-style.md` topics and route to them from `.ai/README.md`. Multiple languages may have different conventions without being contradictory.
6. Document the exact existing verification commands and their scope. Proposing a formatter/linter is not permission to install dependencies, reformat the repository, or enable CI. Check compatibility before proposing such changes. A checker covers only its implemented rules, not an entire handbook.

## Keep three decisions separate

- **Language style:** Names, formatting, imports, comments, language idioms.
- **Application architecture:** Module responsibilities, dependency direction, transaction ownership, and framework-specific boundaries. Do not impose Controller/Service/DAO on every language or architecture, or add empty layers merely to resemble a handbook.
- **External API contracts:** HTTP paths, methods, field casing, errors, pagination, versioning, and compatibility. These need a separate project contract; language method naming does not determine URL naming. Record the actual API style and consumers before choosing conventions.

For example, a project can use one naming convention inside Python and a different casing in its JSON contract. Document mapping and compatibility instead of renaming a published API to match source-code style.

If no suitable source is listed, find primary language/framework documentation and follow the same adoption process. If external sources are unavailable, record the limitation and use supplied/local evidence without claiming an upstream source was verified.
