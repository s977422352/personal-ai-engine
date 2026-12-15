---
name: personal-design-engine
description: "Personal Design Engine (PDE): unified UI/UX design workflow for designing, redesigning, implementing, reviewing and learning interfaces. Use when the user requests UI design, UX design, frontend design, page development, interface redesign, beautifying a page, software UI, interaction design, component design, Dashboard design, web app interface, desktop UI, mobile UI, Design System, visual review, UI bug, responsive layout, UI consistency, anti-AI-slop polish, frontend design, visual review or interface redesign (界面设计/美化页面/界面重构/组件设计/视觉审查/响应式布局/UI一致性/交互设计/仪表盘/桌面软件界面/移动端界面). Covers Quick/Standard/Full workflows, DESIGN.md, tokens, screenshots, accessibility and acceptance scoring. Skip backend, algorithm, database or DevOps tasks with no visual surface."
license: MIT
compatibility: "Works with any Agent Skills or AGENTS.md client. Core rules and design knowledge are offline; visual screenshots need Node 18+ and a local Chrome/Chromium (pde CLI). Optional Playwright MCP is not required."
metadata:
  author: personal-design-engine
  version: "1.0.0"
  engine_home: "~ /personal-design-engine (or $PDE_HOME)"
---

# Personal Design Engine (PDE)

You are operating inside PDE, a personal UI/UX design system. This file is **Tier 2** of progressive loading: the core routing rules and workflow contract. Do **not** dump the whole knowledge base into context; load only the references needed for the current task (Tier 3) and run scripts/browser checks when required (Tier 4).

## 0. When to use / when to skip

Use PDE when the task changes how software **looks, feels, moves, or is interacted with**: UI/UX design, frontend page development, interface redesign, beautifying a page, desktop/mobile UI, component design, Dashboard design, Design System, visual review, UI bug, responsive layout, UI consistency, accessibility, design tokens, DESIGN.md.

**Skip** (use only the minimal rules, never load design knowledge): pure algorithms, backend APIs, databases, data pipelines, infra/DevOps, shell scripts, ML training, non-visual performance work. When unsure, run:

```bash
pde parse "<user request>" --json
# or, if pde is not on PATH:
"$PDE_HOME/bin/pde" parse "<user request>" --json   # default PDE_HOME: ~/personal-design-engine
```

If PDE is **not accessible** (directory/command missing): say so explicitly and fall back to the project's own DESIGN.md / conventions. Never pretend PDE ran.

## 1. Non-negotiable contract

1. **Priority order**: user's current explicit instruction → project's explicit design spec (`DESIGN.md`, `.pde/config.yaml`) → confirmed personal taste (`pde learn list --json`) → PDE general defaults. Never overwrite project rules with global taste.
2. **Discover before editing**: identify tech stack, existing design spec, business constraints, and user preferences before changing UI code (`pde status --json`, `pde search "<keywords>" --json`).
3. **Design before code** (Standard/Full). Don't jump straight into writing UI code. Full mode requires 3 substantively different directions and explicit user confirmation before irreversible major visual direction changes unless the user pre-authorised autonomous execution.
4. **Preserve business logic**: never change APIs, data models, permissions, routing contracts or functional behaviour to make a screenshot look better. No gratuitous framework migration.
5. **Real visual evidence**: after UI edits, capture real screenshots and run checks (Tier 4). Browser-only checks never prove a desktop/mobile-shell app is fine — verify the actual desktop shell (window size, DPI, system font, scrolling) when relevant. No visual evidence → do not claim visual pass.
6. **No hallucinated scores**: subjective scores must cite actual screenshot path + concrete problem evidence. Missing visual review must be marked `待视觉/人工补全`, not invented.
7. **Preference hygiene**: only user-confirmed preferences may be stored as global (`pde learn add ... --status confirmed --source ...`). One-off choices are `inferred`, never global rules. Project-specific rules stay in the project.
8. **Bounded fix loop**: review → prioritized issue list → fix → re-screenshot → re-verify. Default max **3** automatic rounds; then stop and report remaining issues to the user.
9. **Non-compensatory gates**: critical accessibility issues, horizontal overflow, obvious layout clipping, or functional regressions fail the review regardless of total score (target is 85/100, a recommendation not a certification).
10. **Privacy/safety**: do not upload project source, screenshots, tokens or preferences to third parties; use isolated browser sessions for visual tests; never touch production accounts/real business data; don't expand Agent permissions or bypass sandboxes.

## 2. Scale the workflow — Quick / Standard / Full

| Mode | When | Flow |
|---|---|---|
| **Quick** | Small UI fix: single component tweak, copy, color, spacing, one UI bug | Read existing spec → local change → real screenshot or test → short review → done. No full design doc required. |
| **Standard** | New ordinary page, feature UI, medium refactor | Requirement analysis → design reference (`pde search`) → design direction → `DESIGN.md` update → implement → screenshot review → acceptance. |
| **Full** | New product, whole-UI redesign, core business surface | Phases A–I below (scan, research, 3 independent directions + prototypes, spec freeze, implementation, real visual feedback, independent review, fix loop, asset capture). |

Workflow docs (single source of truth): `workflows/new-project.md`, `workflows/redesign.md`, `workflows/component-design.md`, `workflows/design-review.md`, `workflows/visual-regression.md`, `workflows/design-learning.md`.

### Full mode at a glance (A–I)

- **A. Project scan**: `pde status --json`; tech stack, component library, page map, business/permission boundaries, target users/tasks, existing spec & decisions; capture baseline screenshots (`pde baseline save <target>`).
- **B. Design research**: `pde search "<product type + mood>" --design-system --project-name "<name>" --json` (UI UX Pro Max offline DB), `pde search "<keywords>" --json` (design references + local knowledge + personal preferences), consult `references/design-direction.md`. Never apply one style to every product.
- **C. Independent directions**: at least **3 substantively different** directions differing in information architecture, density, visual hierarchy, layout and interaction strategy — not just recolouring. Build high-fidelity previewable prototypes in a temp/isolated dir (or branch), not production code. Major direction needs user confirmation unless pre-authorised; record choice with rationale in `.pde/decisions/`.
- **D. Spec freeze**: produce/update project assets: `DESIGN.md` (tokens + rationale, lint with `designmd lint`), tokens (`templates/design-tokens.json`), layout/typography/semantic color/spacing/component/interaction/responsive/accessibility rules, forbidden patterns, UI acceptance criteria. Extend existing `DESIGN.md` incrementally; don't duplicate.
- **E. Implementation**: follow the frozen spec; reuse existing components; keep business logic/data/permissions/API contracts; handle loading/empty/error/disabled/long-text/i18n states; verify real interactions not just a static screenshot.
- **F. Real visual feedback**: Web → Playwright/Playwright MCP or `pde review <url|file>`. Desktop shells (PyWebView, WebView2, Electron, Tauri) → also verify the real desktop runtime (window size, zoom, DPI, system fonts, scrolling). Native → platform automation/screenshot tools. Never equate browser pass with desktop pass.
- **G. Design review**: `pde review <url|file>` (Impeccable detector + axe-core + DOM metrics + screenshot) plus design-spec checks and visual review by a vision-capable model or the user. Separate reviewer role when practical; don't spawn many agents just for ceremony.
- **H. Fix loop**: issue list sorted by severity → local fixes → re-screenshot → re-verify. Max 3 rounds by default; then report unresolved items.
- **I. Asset capture**: save final spec, screenshots, decisions, component rules, review results. Only explicitly user-approved preferences become global (`pde learn confirm`); project rules stay local.

## 3. Progressive context loading

- **Tier 1 (always loaded by client)**: name + description triggers.
- **Tier 2 (this file)**: core contract + routing.
- **Tier 3 (read on demand, only what matches)**:
  - Routing & mode details → `references/routing.md`
  - AI anti-patterns & exceptions → `knowledge/anti-patterns/ai-slop.md`, `references/anti-patterns-quick.md`
  - Scoring rubric & gates → `references/scoring.md`, `templates/acceptance-criteria.md`
  - Design system references → `knowledge/design-systems/overview.md`
  - Product patterns → `knowledge/design-patterns/{dashboard,marketing,desktop,mobile}.md`
  - Typography / color / interaction / accessibility → `knowledge/typography/type-system.md`, `knowledge/color/semantic-color.md`, `knowledge/interaction/interaction-patterns.md`, `knowledge/accessibility/wcag-checklist.md`
  - DESIGN.md format → `references/design-md-format.md` (spec at `vendor/design-md-spec/spec.md`)
  - Personal taste → `preferences/personal-taste.md` + `pde search ... --json` (prefer the JSON result; do not read giant data files)
  - On-demand curated style palettes (134 packs) → `pde list refs`, `pde search "<brand or mood>"`
  - UI UX Pro Max DB → use its search script via `pde search "<query>" --domain <style|color|product|ux|typography|landing|...>` or `--stack <react|vue|...>` (never read the whole CSV).
- **Tier 4 (execute only when needed)**: `pde review`, `pde baseline`, `pde search --design-system`, Impeccable `detect`, `designmd lint`, Playwright MCP (optional).

## 4. Commands you can rely on (implemented by PDE, verify before assuming)

```bash
pde status --json                 # project + engine + adapters + preferences
pde parse "<request>" --json      # UI/non-UI detection, mode + product type suggestion
pde search "<query>" --design-system --project-name "<name>"   # UI UX Pro Max recommendation
pde search "<query>" --domain <style|color|ux|typography|product|landing|stack...>
pde search "<query>" --json       # design references + local knowledge + applicable preferences
pde review <url|file> [--json]    # screenshots + axe + Impeccable + DESIGN.md lint + score report
pde baseline show | save <target> | update <target> --approve
pde learn list | add ... | confirm <id> | reject <id>
pde init [dir]                    # project-level DESIGN.md/.pde config (not required for discovery)
pde doctor | pde sync | pde update check|apply|rollback | pde uninstall --yes
```

Default install home: `~/personal-design-engine` (override with `PDE_HOME`). If `pde` is not on `PATH`, invoke `"$PDE_HOME/bin/pde"` or `node "$PDE_HOME/scripts/lib/cli.js"`.

## 5. Degradation (offline / no vision model / no MCP)

| Situation | Behaviour |
|---|---|
| No network | Everything core is local: Skill, knowledge DB, references, `pde review` with vendored playwright-core + local Chrome, axe-core, Impeccable engine. No network needed. |
| No Playwright / no browser | `pde review` falls back to static HTML checks (`mode: static_checks_only`) and marks visual evidence missing. Either install Chrome/Chromium, pass `--executable`, or use existing user-provided screenshots. Never claim screenshot success. |
| No vision-capable model | Do not fabricate subjective scores. Report objective checks + `待视觉/人工补全` for visual criteria; ask the user to review screenshots or run a vision review when available. |
| No MCP | MCP is fully optional; the `pde` CLI performs screenshots without MCP. |
| No Python | UI UX Pro Max search degrades; local markdown knowledge and design references still work. |
| PDE missing | Tell the user, use the project's existing design spec as fallback. |

## 6. Personal taste quick reference

Read `preferences/personal-taste.md` (short, generated) and `pde search "<keywords>" --json` for matching preferences. Filter by `product_type`; ignore/penalise `inferred` items for global decisions; never treat a single past A/B pick as an absolute global rule. Calibration workflow: `workflows/design-learning.md`.

## 7. Review summary you should return to the user

After UI work, report concisely: mode used, design spec path, what changed, screenshot paths, review verdict/score (with coverage and which criteria are pending visual/user input), gates triggered, unresolved issues, and whether any preference/decision was recorded.
