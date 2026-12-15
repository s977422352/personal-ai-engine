# Design Direction & Independent Proposal Guide (Full mode Phase B–C)

## Research inputs (Phase B)

1. **Product-type lookup** — run UI UX Pro Max via PDE:
   ```bash
   pde search "<product type + audience + mood>" --design-system --project-name "<Project>"
   ```
   Read the output critically: pattern, style, palette, typography, effects, avoid list. It is a recommendation engine, not a mandate. Verify fit for platform/product before applying.
2. **Domain guideline lookup** — targeted questions:
   ```bash
   pde search "dense data table filters" --domain ux
   pde search "developer tool" --domain style
   pde search "fintech calm trustworthy" --domain color
   pde search "dashboard typography numeric" --domain typography
   ```
3. **Curated design references & personal taste** — `pde search "<keywords>" --json` returns matching `DESIGN.md` packs (134 real-world analyses), local knowledge hits, and applicable preferences. Read only the top 1–2 referenced DESIGN.md files.
4. **Mature design systems** — consult `knowledge/design-systems/overview.md` only for the systems relevant to the stack (e.g. Radix/shadcn for React, Fluent for Windows desktop, Ring UI for JetBrains-style density).
5. **Existing project** — `DESIGN.md`, theme files, prior decisions. In redesigns, the incumbent look is **evidence and anti-reference**, not a template to polish halfway.

## Three substantively different directions (Phase C)

Each direction must differ on at least **three** of: information architecture, density, visual hierarchy, layout model, navigation model, interaction strategy. Changing only the accent color is NOT a direction.

For each direction write a short brief (use `templates/design-brief.md`):

| Field | Content |
|---|---|
| Name & one-line thesis | e.g. "Ops Cockpit — density-first, keyboard-driven" |
| Target user & primary task | Concrete jobs-to-be-done |
| Layout / IA | Shell (sidebar/topbar/split), navigation depth, key regions |
| Density | Rows/height, spacing scale, information per viewport |
| Visual language | Typography, color role, radius/elevation, iconography, motion |
| Interaction strategy | Keyboard shortcuts, command palette, batch actions, inline edit |
| Why it fits this product | Evidence from product type / references / preferences |
| Trade-offs / risks | What it sacrifices |
| Prototype artifact | Path to static HTML/React preview built in an isolated dir (e.g. `/tmp/pde-prototype-<project>/`) |

## Prototype rules

- Build in a **temporary or isolated directory/branch**, never directly on production code.
- Use real content structure (realistic labels, data volumes, long text, empty/error states).
- Make each direction previewable in the browser and screenshot all three with `pde review <file>` for comparison.
- Present trade-offs side by side; do not just list features.

## Decision & authorisation

- Major visual direction changes require **user confirmation** before formal implementation.
- If the user has explicitly authorised autonomous execution, choose the direction best supported by project constraints + confirmed preferences, and record the choice and rejected alternatives in `<project>/.pde/decisions/NNNN-direction.json`.
- Never write a project-specific choice into global personal taste without the user explicitly confirming it (`pde learn add ... --status confirmed --source ...`).

## After selection

Proceed to Phase D (spec freeze): update `DESIGN.md` (extend existing), tokens, component rules, acceptance criteria — then implement.
