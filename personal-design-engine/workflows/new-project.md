# Workflow: New Project UI (Full mode)

Use when building a new product's UI from zero or a brand-new major surface.

## Preconditions

- `pde status --json` works; if PDE unavailable, tell user and use project conventions.
- Know product type, target users, primary tasks, platform(s), tech stack.

## A. Project scan

1. `pde status --json` and `pde init` (if not initialised) to record stack/config.
2. Identify existing pages, component library, business logic/permission boundaries, tests.
3. Define target users, key scenarios, task paths.
4. Check existing `DESIGN.md` / decisions; if none, plan to create.
5. Save baseline screenshots if any UI exists (`pde baseline save <target>`).

## B. Design research

1. `pde search "<product type + audience + mood>" --design-system --project-name "<name>"` — record what fits and what to reject.
2. Targeted domain lookups: `--domain ux|style|color|typography|product`, `--stack <stack>`.
3. `pde search "<keywords>" --json` — design references (134 packs), local knowledge, applicable personal preferences.
4. Consult `knowledge/design-systems/overview.md` for relevant systems; pick patterns per product type.
5. Do **not** apply one style to all products; justify the direction from product evidence.

## C. Independent design directions (≥3)

Produce at least three substantively different directions (IA, density, hierarchy, layout, interaction — not just color). Use `templates/design-brief.md`, build previewable high-fidelity prototypes in an isolated temp directory, screenshot them via `pde review <file>`. Present trade-offs to the user; get confirmation for major visual direction unless pre-authorised autonomous execution. Record decision in `.pde/decisions/NNNN-direction.json`.

## D. Design spec freeze

Create/update project-level assets:

- `DESIGN.md` (tokens + rationale; validate with `pde review` lint or designmd lint)
- `templates/design-tokens.json` adapted to the project (or project's token format)
- layout rules, typography, semantic colors, spacing scale, component specs
- interaction rules (states, feedback, motion, reduced-motion)
- responsive strategy and breakpoints
- accessibility requirements (WCAG AA, keyboard, focus, labels)
- forbidden patterns / exceptions
- UI acceptance criteria (`templates/acceptance-criteria.md`)
- If a DESIGN.md already exists: extend incrementally, do not duplicate.

## E. Implementation

1. Follow the frozen spec; reuse existing components; prefer tokens over raw values.
2. Preserve business logic, data models, permissions, API contracts; no framework migration just for looks.
3. Cover loading / empty / error / disabled / long-text / i18n states.
4. Verify real interactions (keyboard, focus, form validation), not just static screenshots.
5. Desktop shells (PyWebView/WebView2/Electron/Tauri): verify the desktop runtime too.

## F. Real visual feedback

- Web: `pde review <url|file>` (Playwright/Chromium + axe + Impeccable + DESIGN.md lint).
- Desktop shell: browser checks + actual shell screenshots (window size, DPI, system font, scrolling).
- Native: platform screenshot/automation tools.
- Never equate browser pass with desktop pass.

## G. Design review

1. `pde review` objective findings; add evidence-backed visual findings (with screenshot paths) via `--visual-findings`.
2. Check the spec against G-list of `references/scoring.md` (hierarchy, consistency, spacing, typography, color semantics, interaction efficiency, density, responsive, accessibility, edge states, functional regression, AI anti-patterns).
3. Separate reviewer role when practical.

## H. Fix loop

Prioritise by severity; fix → re-screenshot → re-verify. Max 3 rounds default; then report unresolved issues.

## I. Asset capture

Save final spec, screenshots, decisions, component rules, review reports. Only explicitly user-approved preferences go global (`pde learn add ... --status confirmed --source ...`). Project-specific rules stay in project.
