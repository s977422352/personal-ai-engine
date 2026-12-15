# Interaction Patterns

## Core principles

1. **Efficiency first for operability screens**: fewer clicks, keyboard shortcuts, command palette, inline edit, batch actions. Visual flourish is secondary.
2. **Every action gives feedback** within the same frame: pressed/active state, optimistic UI or spinner, success/error toast, disabled state during submission.
3. **State coverage is mandatory**: loading (skeleton for structure, spinner for short waits), empty (first-run vs zero-results differ), error (actionable, near context), disabled (with reason via tooltip), partial/offline.
4. **Focus management**: focus-visible ring always; modals trap focus and restore it; menus support arrow keys + Esc; skip links in app shells.
5. **Motion is functional**: 120–180ms state transitions, 200–300ms larger surfaces; ease-out entering, ease-in exiting; respect `prefers-reduced-motion`; never animate layout-critical dimensions (`width/height` jank) when transform/opacity can do it.

## Navigation patterns

- **App shell**: sidebar (collapsible) + top bar for context/actions. Persist collapse state. Active indicator via background + text weight, not color alone.
- **Tabs**: for sibling views within one context; deep-linkable if state matters.
- **Command palette**: for power users in tools; `Ctrl/Cmd+K`; discoverable via button + hint; keyboard navigable.
- **Breadcrumbs**: hierarchical navigation depth ≥ 3.
- **Mobile**: bottom nav ≤ 5 primary destinations; back behaviour predictable; safe areas respected.

## Feedback & overlays

- Toasts: non-blocking, concise, auto-dismiss long enough to read, with undo for destructive actions.
- Modals: for focused decisions; don't stack modals; Esc closes; backdrop click only if non-destructive.
- Popovers/menus: accessible primitives (Radix/Fluent/Ring UI), positioned with collision handling.
- Destructive actions: explicit confirmation with object name; or undo window for low-stakes.

## Forms

- Labels visible always; helper text before error; validate on blur/submit, not on every keystroke (except async availability checks with debounce).
- Inline field errors linked via `aria-describedby`; preserve user input on error.
- Multi-step: show progress and allow back without losing data.

## Tables & data-dense views

- Sticky header for long lists; column alignment by data type (numbers right, text left); tabular numerals.
- Filters/search state reflected in URL where practical; show active filter chips with clear-all.
- Bulk selection shows contextual toolbar; row actions available via keyboard and not hover-only.
- Empty after filter ≠ empty dataset: offer clear-filters action.

## Desktop-native feel (when applicable)

- Use system font stack and native-feeling control heights (28–32px compact).
- Keyboard shortcuts + menus; respect OS scrollbars/window controls; avoid web-style giant padding.
- Verify in the actual shell (DPI scaling, window min size, zoom).
