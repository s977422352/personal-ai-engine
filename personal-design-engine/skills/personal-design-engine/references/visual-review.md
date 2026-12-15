# Real Visual Feedback & Review Protocol

## Step 1 — Choose the real runtime

| Target | Required verification |
|---|---|
| Web app / static HTML | `pde review <url|file>`: headless Chromium via vendored playwright-core + local Chrome; captures mobile-390 / tablet-768 / desktop-1440 full-page PNGs, DOM metrics, axe-core, Impeccable detect, DESIGN.md lint. |
| Desktop shell (Electron / Tauri / PyWebView / WebView2) | Browser checks **plus** real shell verification: window min/typical size, zoom, DPI/scaling, system font fallback, native scrollbars, menu/titlebar. State clearly what was verified in the shell vs only in browser. |
| Native desktop / mobile | Platform UI automation + screenshots (e.g. XCTest/UI Automator/Appium/Accessibility tools) when available; otherwise mark as unverified and ask user for screenshots. |
| Running dev server | Start the project's own run command (from `.pde/config.yaml` `run_command`), wait until ready, review `http://localhost:<port>`. Isolated browser context; do not log in to production accounts or use real customer data. |
| Already-have screenshots | Pass via `--visual-findings <json>` or place under baseline; visual findings must reference an existing screenshot path. |

## Step 2 — Capture

```bash
pde review http://localhost:5173 --json
pde review ./public/index.html
pde review http://localhost:5173 --viewportx 2>/dev/null || pde review http://localhost:5173 --viewports 390x844,1440x900
```

Outputs to `<project>/.pde/reviews/run-<timestamp>/`: `report.json`, `report.md`, `*.png` (plus `diff/` when a baseline exists).

Captured automatically:
- screenshots per viewport (animations/transitions disabled, reduced motion),
- horizontal overflow + overflowing element list,
- heading hierarchy & skips, h1 count,
- images missing alt / dimensions,
- interactive targets < 32px, controls without accessible names, inputs without label,
- tiny text (< 11px), card-like count, gradient-text / pill-radius heuristics,
- console errors, page errors, failed requests,
- axe-core violations (critical/serious/moderate/minor) with node targets,
- static findings (gradient text, purple gradient, glassmorphism, pill radius, emoji-as-icon),
- Impeccable `detect` deterministic slop/quality rules,
- DESIGN.md lint summary.

## Step 3 — Review as a designer (subjective, evidence-backed)

For each subjective finding, record:

```json
{
  "id": "weak-primary-hierarchy",
  "severity": "high",
  "criterion": "information_hierarchy",
  "title": "主操作按钮与次要操作权重接近",
  "message": "主按钮为描边样式，与次要按钮视觉权重相同，用户难以判断下一步。",
  "evidence": {
    "screenshot": ".pde/reviews/run-xxx/desktop.png",
    "region": "toolbar top-right",
    "observation": "两个按钮同为 1px 边框 + 白底"
  }
}
```

Then run:
```bash
pde review <target> --visual-findings visual-findings.json
```
Findings without `evidence.screenshot` are rejected and listed under `visual_review.rejected_findings`. Visual criteria only become `evidence_backed_visual` when such a finding exists (or user scores are supplied).

## Step 4 — Fix loop

1. Read `report.json` / `report.md`; handle `critical`/`high` first, especially gate triggers.
2. Fix locally; re-run `pde review <target>` into a new run dir.
3. Compare verdict/score/findings; stop after **3 rounds** max and report what remains.

## Step 5 — Baseline

- First approved UI: `pde baseline save <target>` (only after user or design owner approves the UI).
- Later regression: `pde review` auto-diffs against baseline (info-level by default, not a failure).
- Update baseline only with explicit approval: `pde baseline update <target> --approve`.

## Degradation matrix

| Missing capability | What `pde review` does | What you must say |
|---|---|---|
| No Chrome/Chromium | `mode=static_checks_only`, findings from HTML only, no screenshots | "未生成真实截图；请安装 Chrome/Chromium 或提供截图" |
| No Impeccable | skips detector (rare; vendored) | note detector unavailable |
| No axe-core | skips a11y engine | note axe unavailable |
| No vision model | objective scores only; visual criteria `待视觉/人工补全`, coverage < 1 | explicitly list pending visual criteria |
| No network | all of the above still works offline | none needed |
