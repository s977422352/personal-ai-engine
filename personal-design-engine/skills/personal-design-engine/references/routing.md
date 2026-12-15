# PDE Routing Reference

This reference explains how to choose a workflow mode, which knowledge files to load, and where each artifact belongs.

## 1. Task triage

Run `pde parse "<request>" --json` when unsure. The parser is keyword-based and deliberately conservative:

- **UI task** if the request matches UI/UX, page, component, layout, visual, dashboard, design system, visual review, responsive, interaction, styling, typography, color, etc.
- **Non-UI task** if it only matches backend/algorithm/database/DevOps/ML/shell keywords and has no UI keywords → do **not** load PDE knowledge. Reply without invoking design workflow.
- **Mixed task** (e.g. "add an orders API and an orders dashboard page"): apply PDE only to the UI part; preserve API/data contracts; do not let design work change backend logic.

## 2. Mode selection

| Signal | Mode |
|---|---|
| Single component, spacing/color/copy tweak, one UI bug, "fix/tweak/adjust" (修复/调整/颜色/间距/小改) | Quick |
| New ordinary page/screen, feature UI, medium refactor, dashboard, form, component library addition | Standard |
| New product, whole-site/whole-UI redesign, core business surface, Design System from scratch, "from zero / 整套 / 全新" | Full |
| Ambiguous | Start Standard; escalate to Full if the scope turns out to affect >1 page or visual identity. |

Mode selection must be stated to the user (one line is enough).

## 3. Progressive loading map

| Need | File / command | Tier |
|---|---|---|
| Core contract | `skills/personal-design-engine/SKILL.md` | 2 |
| Anti-patterns quick list | `skills/personal-design-engine/references/anti-patterns-quick.md` | 3 |
| Detailed anti-pattern governance | `knowledge/anti-patterns/ai-slop.md` | 3 |
| Scoring rubric & gates | `skills/personal-design-engine/references/scoring.md` | 3 |
| Design direction guidance | `skills/personal-design-engine/references/design-direction.md` | 3 |
| DESIGN.md format | `skills/personal-design-engine/references/design-md-format.md` | 3 |
| Visual review protocol | `skills/personal-design-engine/references/visual-review.md` | 3 |
| Product-type pattern | `knowledge/design-patterns/*.md` (only the matching type) | 3 |
| Reference design systems | `knowledge/design-systems/overview.md` | 3 |
| Accessibility | `knowledge/accessibility/wcag-checklist.md` | 3 |
| Typography / color / interaction | matching file under `knowledge/` | 3 |
| Curated style lookups | `pde search "<product/mood>" --design-system`, `--domain style|color|typography|ux` | 4 |
| Curated DESIGN.md packs (134) | `pde list refs`, `pde search "<brand>"` | 4 |
| Personal preferences | `preferences/personal-taste.md`, `pde search ... --json` | 3 |
| Screenshots + checks | `pde review <target>` | 4 |

**Never** read entire CSV databases under `vendor/ui-ux-pro-max/data` into context — query them with `pde search` / the script.

## 4. Artifact ownership

| Artifact | Location | Notes |
|---|---|---|
| Project config | `<project>/.pde/config.yaml` | Product type, stack, style, spec path, review mode, run command, test entries, screenshot dir, engine version, local preference overrides. |
| Project design spec | `<project>/DESIGN.md` (or path in config) | Single source of truth for that project. Extend, don't duplicate. |
| Project preference overrides | `<project>/.pde/preferences.yaml` | Only overrides a subset; never edits global taste. |
| Decisions | `<project>/.pde/decisions/NNNN-*.json` | Chosen direction, rejected alternatives, rationale, approver. |
| Reviews | `<project>/.pde/reviews/run-*/` | `report.json`, `report.md`, screenshots, diffs. |
| Screenshot baseline | `<project>/.pde/screenshots/baseline/` | Only updated via `pde baseline update ... --approve`. |
| Global design knowledge | `$PDE_HOME/knowledge/` | Authoritative, shared across projects. |
| Global personal taste | `$PDE_HOME/preferences/` | Only user-confirmed items are authoritative; git-ignored personal data supported. |
| Vendored third-party | `$PDE_HOME/vendor/` | Pinned versions; see `config/dependency-lock.json`. |

## 5. When the project already has a design system

1. Read existing `DESIGN.md` / tokens / theme CSS first.
2. `pde review` lints `DESIGN.md`; fix structural errors before adding tokens.
3. New tokens must extend the existing scale and semantic naming; no duplicate parallel token sets.
4. If project spec conflicts with global personal taste → **project spec wins**; note the conflict in the decision log and (optionally) ask the user whether to update global taste.
