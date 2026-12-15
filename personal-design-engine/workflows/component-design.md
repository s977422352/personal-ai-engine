# Workflow: Component Design / Change (Quick or Standard)

Use for designing a new reusable component or adjusting an existing one (button, table, form field, modal, nav item, card, etc.).

## 1. Classify

- Purely local tweak (color/spacing/copy/single state bug) → **Quick**.
- New reusable component, or change affecting multiple usage sites → **Standard**.
- Component system foundation → follow `new-project.md` / Full.

## 2. Context check (Quick & Standard)

- Read `DESIGN.md` (tokens, component rules) and nearby existing components; reuse tokens and patterns.
- `pde search "<component> <intent>" --domain ux` or `--stack <stack>` when guidance is needed.
- Note existing variants/states to keep API compatibility (props, class names, events).

## 3. Design the component contract (Standard)

Document (in DESIGN.md or component docstring):
- anatomy, variants, sizes, states: default / hover / focus-visible / active / disabled / loading / error / selected
- keyboard interaction & ARIA roles, focus order, reduced-motion behaviour
- content rules: long text, truncation, i18n, numeric alignment, empty content
- token mapping (no raw hex/px where tokens exist)
- responsive behaviour & touch target size (≥ 32px, ideally 44px on touch)

For widget libraries, prefer established accessible primitives (Radix/shadcn, Fluent, Ring UI, Carbon, Material) rather than custom-built focus management.

## 4. Implement

- Follow existing component structure/idioms; minimal diff; no unrelated refactors.
- Preserve existing props/behaviour; add new states without breaking callers.
- Run typecheck/build and existing component tests.

## 5. Verify

- Render a preview/story page (temporary or existing Storybook/dev page) and run `pde review <url|file>`.
- Check all states (trigger them in the preview) and keyboard focus.
- For Quick mode: a screenshot or targeted test + brief review is sufficient (no full design doc).

## 6. Review & record

- Fix any `critical`/`high` findings; re-screenshot. Max 3 rounds.
- If the component sets a new convention, add it to `DESIGN.md` component section.
- If the user explicitly approves a preference, record with `pde learn add ... --status confirmed --source ...`.
