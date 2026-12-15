# Semantic Color System

## Three layers

1. **Primitive palette** (raw ramps): e.g. `neutral-0..950`, `blue-50..900`, etc.
2. **Semantic roles** (what components use):
   - Surfaces: `canvas`, `surface`, `surface-2`, `overlay`
   - Lines: `border`, `border-strong`, `divider`
   - Text: `text`, `text-muted`, `text-subtle`, `text-on-accent`, `text-disabled`
   - Actions: `accent`, `accent-hover`, `accent-active`, `accent-subtle`, `on-accent`
   - Status: `success`, `warning`, `danger`, `info` (+ subtle backgrounds + text variants)
   - Focus: `focus-ring`
3. **Component tokens** (optional): component-specific mapping referencing semantic roles.

## Rules

- Components must use semantic tokens, not raw hex or primitive ramp values directly.
- One prominent accent color for primary action/selection; status colors only signal status, never decoration.
- Verify contrast pairs explicitly: text/canvas ≥ 4.5:1, text-muted ≥ 4.5:1 for essential secondary text, border-strong/input boundaries ≥ 3:1.
- Dark mode is a full semantic remap (not `invert` / simple lightness flip): keep elevation via raised surface lightness, reduce saturation of accents, keep success/warning/danger distinguishable.
- Do not encode status by color alone (add icon/label).
- Avoid the template cluster: purple-to-blue gradient backgrounds, neon cyan-on-dark accents, gradient text, glowing shadows. Use `pde review` to detect `ai-color-palette` / `gradient-text`.
- Charts: use accessible categorical palette (max ~8 distinct hues, patterns/labels supplement color), consistent with brand accent.

## Practical starter palettes

Use UI UX Pro Max offline DB for product-specific palettes:

```bash
pde search "developer tool dark" --domain color
pde search "fintech trustworthy" --domain color
```

Evaluate contrast and product fit; don't blindly copy.

## DESIGN.md format

```yaml
colors:
  canvas: "#FFFFFF"
  surface: "#F7F7F8"
  border: "#D9D9DE"
  text: "#17171A"
  text-muted: "#5F606B"
  accent: "#1F5AE0"
  on-accent: "#FFFFFF"
  success: "#1E7F4F"
  warning: "#9A6400"
  danger: "#C22B2B"
```
