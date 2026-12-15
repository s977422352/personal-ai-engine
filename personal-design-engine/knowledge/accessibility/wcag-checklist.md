# Accessibility Checklist (WCAG 2.1 AA oriented)

Used by PDE review (axe-core + DOM metrics) and design/implementation workflows.

## Must-pass gates (PDE hard gate)

- **Critical axe-core violations = 0** (e.g. missing accessible names on interactive roles, nested interactive controls, severe ARIA misuse).
- **Form controls have labels**: `<label for>` / wrapping label / `aria-label` / `aria-labelledby`. Placeholder alone is not a label.
- **Icon-only buttons have accessible names** (`aria-label` or visually-hidden text).
- **Images**: meaningful `alt`; decorative `alt=""`.

## Visual accessibility

- Text contrast ≥ 4.5:1 (normal), ≥ 3:1 (large ≥ 18.66px bold or 24px).
- Non-text UI contrast ≥ 3:1 (borders of inputs, icons conveying meaning, focus indicators).
- Do not use color alone for status (add icon/text).
- Focus indicator clearly visible (≥ 2px, 3:1 against adjacent colors); never `outline: none` without replacement.
- Target size: ≥ 32×32 CSS px for pointer; 44×44 for touch-oriented UI.

## Keyboard & semantics

- All interactive elements reachable via keyboard; Tab order matches visual order.
- Logical heading hierarchy: one `h1` per page; no skipped levels (h1 → h3).
- Skip-to-content link for app shell navigation.
- Modals/menus: focus trap, Esc closes, focus returns to trigger; use accessible primitives.
- Custom widgets (tabs, combobox, menus) follow WAI-ARIA authoring practices or use Radix/Fluent/Ring/Material primitives.
- `lang` attribute on `<html>`; viewport meta allows zoom (`user-scalable=no` is a violation).

## Motion & timing

- Respect `prefers-reduced-motion`; avoid animation-only feedback.
- No content flashing > 3 times/sec.
- Auto-dismissing toasts are avoided or pauseable.

## Forms & errors

- Error messages associated with fields (`aria-describedby`, `aria-invalid`), shown near the field, text-based.
- Error summary with links when many fields.
- Required fields indicated in text, not color only.

## Mobile / desktop specifics

- Touch targets with adequate spacing; safe-area insets respected.
- System font scaling / zoom up to 200% without loss of content.
- Desktop: keyboard shortcuts discoverable; native focus ring conventions respected where appropriate.

## How PDE checks

- `pde review` injects axe-core 4.14.1 and records violations with node targets and impact levels.
- DOM metrics flag missing alt, labels, accessible names, tiny targets, heading skips.
- Visual contrast on gradients / images may appear in axe `incomplete` — manually verify.
- Subjective/visual items (focus visibility quality, reading order) require screenshot/manual confirmation and go into `--visual-findings`.
