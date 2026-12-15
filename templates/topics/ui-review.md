# UI-R — UI acceptance checklist

Trigger: UI implementation or review. Record pass/fail/not-applicable/unverified with evidence for every applicable item.

- [ ] Existing business fields, filters, actions, permissions and validation preserved or intentionally changed.
- [ ] Approved navigation, component hierarchy, typography, density, tokens and action alignment used.
- [ ] All supported themes/locales checked; long values, zero, null and translated errors behave correctly.
- [ ] Forms: dirty navigation, duplicate submission, error location and conditional-field reset verified.
- [ ] Lists: paging/query semantics, empty/failed states, row identity and selection preserved.
- [ ] Async: object/scope changes cannot render stale data or submit to the previous object.
- [ ] Overlays: title, controls, focus, keyboard dismissal policy and restoration verified.
- [ ] Short/narrow windows: scroll ownership, tail fields, buttons, pagination and horizontal tables remain usable.
- [ ] Keyboard labels/focus, contrast and non-color status cues reviewed against the agreed target.
- [ ] Browser evidence identifies viewport, revision, language, theme and exercised states.
- [ ] Build, interaction tests and real browser review reported separately; no evidence-free approval.

Exceptions: an unsupported device/state requires an explicit scope decision, not an automatic tick. Technical and visual findings should distinguish new regressions from unrelated existing issues.
