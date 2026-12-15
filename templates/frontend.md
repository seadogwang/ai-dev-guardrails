# Frontend Rules

Applies to UI, interactions, client state, and related tests.

- Reuse existing components and design standards. Do not inherit colors, dimensions, or copy from unrelated projects.
- Cover loading, empty data, failure, retries, denied permissions, and duplicate submissions. Explain the target and consequences of destructive actions.
- Align form validation with contracts and preserve appropriate user input. Follow project conventions for leaving pages with unsaved changes.
- Provide semantics, accessible names, keyboard operation, and visible focus. Verify responsive behavior and contrast in practice.
- Hiding client controls is not server authorization. Do not place secrets in frontend configuration or build outputs.
- Verify interactions and contracts according to change risk and inspect layout in a rendered environment. A successful build is not UI acceptance.
