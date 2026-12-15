# UI-I — Interaction and accessibility

Trigger: forms, lists, navigation, dialogs, asynchronous requests, permissions or destructive actions.

Requirements: cover loading, empty, failure/retry, denied, disabled, submitting and success states. Preserve appropriate filters and dirty form values; explain cancellation/navigation behavior. Prevent duplicate commands and stale responses when scope or selected object changes. Match validation to server contracts and locate errors. Use visible labels, accessible names, keyboard operation and visible focus; preserve/restore focus for overlays. Do not rely only on color or client-side permissions. Clarify destructive effects and affected objects.

Evidence: interaction tests and browser inspection for keyboard/focus, scrolling, reflow, long values, zoom and contrast under supported themes/locales. Define the project's accessibility target rather than asserting blanket WCAG compliance.

Exceptions: unavailable browser/assistive environment remains unverified. Component-library defaults or screenshots alone cannot prove accessibility or usability.
