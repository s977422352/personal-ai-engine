# DESIGN.md Format Reference (Google Labs design.md)

Full spec: `vendor/design-md-spec/spec.md` (upstream: google-labs-code/design.md, Apache-2.0).

## Structure

1. **YAML frontmatter** (or interleaved ` ```yaml ` blocks inside `##` sections) = normative design tokens.
2. **Markdown body** = rationale: why the values exist, how to apply them.

```md
---
version: alpha
name: Project Name
description: Short visual identity summary
colors:
  primary: "#1A1C1E"
  canvas: "#F7F5F2"
typography:
  display:
    fontFamily: Public Sans
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
  body:
    fontFamily: Public Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
rounded:
  sm: 4px
  md: 8px
spacing:
  sm: 8px
  md: 16px
motion:
  fast:
    duration: 120ms
    easing: cubic-bezier(0.2, 0, 0, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.md}"
    padding: 12px
---

## Overview
## Colors
## Typography
## Layout & Spacing
## Components
## Interaction & Motion
## Responsive Strategy
## Accessibility
## Forbidden Patterns / Exceptions
## Acceptance Criteria
```

## Token rules (enforced by `designmd lint`)

- Token references use `{path.to.token}` syntax (e.g. `{colors.primary}`, `{rounded.md}`).
- Component sub-tokens accepted by the linter: `backgroundColor`, `textColor`, `typography`, `rounded`, `padding`, `size`, `height`, `width`. **Do not use** `borderColor` etc. in `components` — put border rules in prose or `colors.border`.
- Colors should be hex strings; typography entries include `fontFamily`, `fontSize` (and ideally `fontWeight`, `lineHeight`).
- `spacing` accepts dimensions or numbers; `rounded` accepts dimensions.
- Contrast checks run on component text/background pairs — ensure WCAG AA (4.5:1 normal, 3:1 large).

## Validate & export

```bash
# via PDE vendored toolchain
node "$PDE_HOME/vendor/toolchain/node_modules/@google/design.md/dist/index.js" lint DESIGN.md
node "$PDE_HOME/vendor/toolchain/node_modules/@google/design.md/dist/index.js" export DESIGN.md --format css-vars
node "$PDE_HOME/vendor/toolchain/node_modules/@google/design.md/dist/index.js" diff OLD.md NEW.md
```

`pde review` automatically lints the project's `DESIGN.md` and attaches the summary.

## Practical authoring notes

- Tokens are normative; prose explains *when and why*. Keep sections concise and specific to the product.
- For dashboards/tools, define density tokens (row height, control heights) explicitly.
- Document semantic color roles (success/warning/danger/info + surfaces) rather than raw hex usage.
- Include a "Forbidden patterns / exceptions" section so review rules have product context.
- If the project already has tokens in CSS/theme files, migrate them into DESIGN.md rather than creating a second conflicting set.
