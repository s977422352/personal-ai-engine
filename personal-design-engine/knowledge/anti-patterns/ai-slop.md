# AI UI Anti-Patterns — Governance Guide

These are **review rules, not absolute prohibitions**. Aim: stop template-looking, low-utility UI without banning legitimate design choices. Every exception must have a product rationale recorded in `DESIGN.md` or `.pde/decisions/`.

## The recognisable "AI default" cluster

When no guidance is given, models converge on: cream/white page, Inter everywhere, oversized heading + gradient, three feature cards in a row, purple-to-blue gradients, rounded-square icon tile above each heading, pill buttons, soft shadows everywhere, glassmorphism panels, emoji as icons, decorative sparkle icons. Impeccable's detector (`pde review` → `evidence.impeccable`) flags many deterministically. Cross-check with `references/anti-patterns-quick.md`.

## Detailed rules

### 1. Card & radius inflation
- **Signal**: every section is a rounded card (`radius >= 16px`), cards inside cards, repeated identical cards for unrelated content, large radius on dense data widgets.
- **Why bad**: borders and shadows compete with content; creates template rhythm; wastes space.
- **Fix**: choose one surface model per screen (e.g. flat canvas + dividers for tools; cards only for discrete objects like products/tasks). Use a documented radius scale with at most 3 steps; dense tools typically 4–8px.
- **Legit use**: consumer galleries, pricing tiers, selectable items where the card is the interaction unit.

### 2. Gradient & glass abuse
- **Signal**: gradient text, purple/indigo gradient backgrounds, `backdrop-filter: blur` on sidebars/cards, neon-on-dark.
- **Why bad**: text contrast issues, GPU cost, strong AI-template association, dates quickly.
- **Fix**: solid semantic colors; one purposeful accent. If a brand uses gradients, restrict to decorative non-text areas with verified contrast.
- **Legit use**: hero backdrop in marketing with controlled overlay contrast; modal scrim over media.

### 3. Shadow & border noise
- **Signal**: 5+ different box-shadows, dark heavy shadows, thick left accent bar on rounded cards.
- **Why bad**: muddy elevation hierarchy; "side-tab" clashes with rounded corners.
- **Fix**: elevation scale with 2–3 tokens; prefer 1px borders/dividers; reserve shadow for floating layers (menus, modals, popovers).

### 4. Icon & emoji decoration
- **Signal**: emoji as icons, icon before every heading, identical icon tile above every card title.
- **Why bad**: noise, inconsistent rendering across platforms, amateur look.
- **Fix**: single SVG icon set (Lucide/Heroicons/Radix Icons/Fluent icons), icons only when they improve recognition; emoji only inside user content.

### 5. Pill & badge spam
- **Signal**: `border-radius: 999px` on tags, buttons, inputs, avatars, counters all at once.
- **Why bad**: weakens shape semantics; capsule buttons + pills everywhere is a template tell.
- **Fix**: reserve pill shape for status chips (optionally) or one intentional family; buttons/inputs use the radius scale.

### 6. Density mismatch
- **Signal**: marketing-style hero spacing inside dashboard/settings; 60px rows; or cramped 24px rows with 12px text in a reader app.
- **Why bad**: low density wastes operator time; excessive density raises error rates.
- **Fix**: pick density per product type; document control/row heights; use `knowledge/design-patterns/*.md`.
- **Legit compact**: pro tools/IDEs can use 28–32px rows with clear focus and hit areas.

### 7. Hierarchy & action ambiguity
- **Signal**: multiple solid primary buttons in one group, primary and secondary buttons visually identical, huge heading pushing task content below fold, weak page title vs section titles.
- **Why bad**: slows decisions, increases mis-clicks.
- **Fix**: one primary action per region; clear type scale; keep headings proportionate to screen type.

### 8. Consistency drift
- **Signal**: off-scale spacing (6/10/14/18/22px), mixed radii, 5 font sizes within a card, mixed icon sets, different border colors.
- **Why bad**: reads as unfinished; inflates CSS.
- **Fix**: token-driven spacing/type/radius/border; review with DESIGN.md lint and visual check.

### 9. Interactions sacrificed for appearance
- **Signal**: hover-only actions without keyboard access, animations blocking input, hidden primary navigation, disabled real controls for a cleaner screenshot.
- **Why bad**: breaks real workflows; accessibility failures.
- **Fix**: keyboard accessible, visible focus, `prefers-reduced-motion`, real states.

### 10. Missing edge states
- **Signal**: no empty/loading/error/disabled/long-text state; layout breaks with 120-char names or i18n strings.
- **Why bad**: production breakage.
- **Fix**: state coverage checklist in acceptance criteria; test with long strings and empty data.

## Review workflow integration

1. `pde review` runs Impeccable detector + static regex + DOM metrics automatically.
2. Findings are warnings/hints unless they trigger defined gates (e.g. critical accessibility, overflow). Do not fail a build solely on stylistic rule matches.
3. Add exceptions to `DESIGN.md` "Forbidden Patterns / Exceptions" and note the waiver so future agents don't flip-flop.
4. Prefer fixing root causes (tokens, component primitives, layout model) over patching individual classes.
