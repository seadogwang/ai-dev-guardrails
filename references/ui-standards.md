# Selecting UI Standards

Use when the project has user-facing screens, regardless of implementation language. This is part of the existing frontend coverage domain, not a mandatory frontend requirement for headless services. Keep the toolkit and generated baseline in English; confirm the product's actual UI languages separately.

## Candidate sources

- [Ant Design](https://ant.design/docs/spec/introduce): A candidate for enterprise web interfaces. Distinguish its design guidance from a particular component-library implementation and version.
- [Material Design](https://m3.material.io/): A candidate design system; choose the relevant platform, edition, and implementation rather than mixing generations.
- [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/): Platform-specific guidance for Apple applications.
- [WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/): Accessibility requirements and techniques for web content. Confirm the project's target conformance level; do not assert compliance from a component-library choice or an automated scan alone.

Sources were checked on 2026-11-04. Record the selected version/retrieval date and adoption evidence. These references are candidates, not automatically mandatory project policies. Existing approved company or product design standards are important inputs; surface conflicts with accessibility requirements rather than silently overriding either.

## New-project interview

Ask at most three related questions per round, reusing answers already given:

1. What kind of product is this, who uses it, and which devices/platforms must it support?
2. Is there a brand guide, existing design system, approved reference, or required component library? If absent, offer a small set of suitable approaches with tradeoffs.
3. Is the interface optimized for dense workflows or spacious exploration? What languages, accessibility target, themes, and responsive behavior are required?

Follow up only where decisions matter: navigation, forms, tables, mobile input, destructive actions, data visualization, or specialized accessibility. Do not invent brand colors, fixed dimensions, or a desktop-first target. Proposed values may be included as clearly labeled options, not approved requirements.

## Existing-project discovery

Inspect component dependencies and versions, theme/token files, global CSS, representative screens, layout/navigation, forms, tables, and interaction tests. Read approved design artifacts when accessible. Record inaccessible design files as a gap. A dependency reveals technology, not proof that its design system has been adopted consistently.

Distinguish approved design decisions, observed implementation, and visual inconsistencies. Render representative screens when the environment permits; otherwise report visual behavior as unverified. Do not infer responsive behavior, keyboard usability, or contrast compliance from source inspection alone. Preserve existing components and identify gaps without redesigning screens as part of guideline initialization.

## Project-specific outputs

Create only applicable topics under `.ai/rules/project/` and route to them from `.ai/README.md`:

- `ui-foundations.md`: Selected design system and version, brand constraints, semantic tokens, typography, spacing, density, themes, breakpoints, and localization. Record exact approved values or their existing token paths; leave undecided values explicit.
- `ui-components.md`: Approved library/version and wrappers; buttons, forms, tables, dialogs, navigation, charts, and criteria for introducing new components. Avoid duplicating library documentation.
- `ui-interactions.md`: Loading, empty, failure, success, denied, disabled, and submitting states; validation, duplicate submission, dirty forms, focus return, navigation preservation, and destructive-action handling.
- `ui-accessibility.md`: Agreed target and verification scope; semantics, names, keyboard/focus behavior, contrast, zoom/reflow, reduced motion, and relevant assistive-technology checks.
- `ui-review.md`: Representative viewport/theme/language/state matrix, visual review, interaction checks, accessibility checks, and evidence required for acceptance.

Small projects may combine these topics. Update assessment.md with sources, pending choices, observed gaps, and actual visual/test evidence. Choosing a design system is not authority to install dependencies, replace components, or change product behavior.

## Completion boundary

A UI specification is complete only when applicable choices and acceptance criteria are documented or justifiably not applicable. Pending decisions mean a draft. An approved specification can exist before implementation; explicitly report that implementation and visual verification remain pending. Neither screenshots alone nor automated accessibility results establish complete usability or accessibility compliance.
