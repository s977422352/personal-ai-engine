# Design System References (knowledge, not vendored code)

Use these as structural references when a project has no explicit design spec or when asked to align with a mature system. The project's own `DESIGN.md` always wins. For concrete curated visual-language packs (134 real-world analyses) use `pde list refs` / `pde search "<name>"`.

## Quick selector

| Project context | Suggested reference | Key traits to borrow |
|---|---|---|
| Internal ops, admin, dense data, enterprise | **JetBrains Ring UI** / **IBM Carbon** / **Ant Design** | Compact rows, restrained color, clear table/toolbar patterns, keyboard-first, low decoration |
| Windows desktop / Microsoft ecosystem | **Fluent UI** | Native typography (Segoe UI Variable), acrylic/mica used with restraint, elevation & focus cues, command bars |
| Developer tools / docs / code UI | **GitHub Primer** | Dense neutral surfaces, mono for identifiers, clear action hierarchy, understated accent |
| Modern marketing / SaaS landing | **Vercel Geist** | Strong typographic hierarchy, high-contrast neutrals, one accent, generous display scale, minimal chrome |
| Cross-platform product with Material feel | **Material Design 3** | Semantic color roles, state layers, elevation levels, motion tokens, adaptive layouts |
| Accessible React component foundation | **Radix UI** (primitives) + **shadcn/ui** (owned components) | Unstyled accessible primitives, focus management, CSS variables, copy-in components (no dependency lock-in) |
| Mobile | Apple HIG / Material 3 adaptive guidelines | Touch targets ≥ 44px, safe areas, platform navigation conventions |

## Principles that transfer across systems

1. **Tokens > raw values**: semantic layers (surface, text, border, accent, status) mapped to primitives; components reference semantic tokens.
2. **Hierarchy via surface + spacing + type**, not decoration. Use borders/dividers before cards; cards before nested cards.
3. **Density is a product decision**: marketing breathes; dashboards/IDEs are compact. Document row heights and control heights.
4. **State coverage is part of the component contract**: hover/focus-visible/active/disabled/loading/error/selected/empty.
5. **Accessibility is built into primitives**: focus-visible rings, labels, ARIA roles, keyboard models, reduced motion.
6. **Motion is functional**: 120–200ms state transitions, no decorative animation loops in tools; respect `prefers-reduced-motion`.
7. **Restraint with accent color**: single primary action color; status colors only for status; avoid gradient text & purple-on-dark defaults.

## Using curated references (`vendor/awesome-design-md`)

134 packs extracted from real products (MIT, VoltAgent/awesome-design-md). They are **inspiration and vocabulary**, not code to import.

```bash
pde list refs
pde search "developer tool dark" --json
# Read a specific pack (first ~150 lines is enough):
sed -n '1,160p' "$PDE_HOME/vendor/awesome-design-md/linear.app/DESIGN.md"
```

When adapting a pack: rename tokens to the project's semantic scale, verify contrast, and remove brand-specific fonts/gradients that don't fit. Never paste a third-party brand DESIGN.md as your own `DESIGN.md` without adaptation and attribution.

## Using UI UX Pro Max database (`vendor/ui-ux-pro-max`, v2.15.0, MIT)

Offline BM25 search over styles, palettes, typography pairings, UX guidelines, landing patterns, charts, icons, GSAP presets and 23 stacks:

```bash
pde search "developer tool dashboard" --design-system --project-name "MyTool"
pde search "error summary validation" --domain ux
pde search "dense data table" --stack react
pde search "fintech calm" --domain color
```

Treat results as **recommendations to evaluate**, not orders: verify platform fit and avoid applying a style that contradicts project DESIGN.md or confirmed preferences. Do not persist unverified output.
