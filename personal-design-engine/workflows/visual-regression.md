# Workflow: Visual Regression & Fix Loop

Use to protect an approved UI and to close the review → fix → verify loop.

## 1. Baseline discipline

- A baseline represents a UI that the user/design owner **approved**.
- Save: `pde baseline save <url|file>`; verify `manifest.json` and PNGs in `<project>/.pde/screenshots/baseline/`.
- Update only with explicit approval: `pde baseline update <url|file> --approve`. Never auto-update.
- Each baseline stores `saved_at`, `source_target`, viewport files, and metrics.

## 2. Regression run

```bash
pde review <url|file>
```

If baseline exists, `pde review` diffs screenshots per viewport (pixelmatch threshold 0.1) and writes `diff/diff-*.png` + `report.evidence.baseline_diff` entries (`identical`, `changed`, `size-changed`, `new`).

- Pixel changes are **information**, not automatically defects (font rendering / AA / content changes can legitimately differ).
- Fail only if project config enables `review.gates.fail_on_screenshot_baseline_mismatch`.
- Interpret `size-changed` seriously (layout break) and `changed` with a high ratio (>2–5%) as likely layout/content shifts; review the diff image.

## 3. Fix loop (bounded)

```
review → issue list sorted by severity → fix highest-severity local issues
       → re-run pde review (new run dir) → compare verdict/findings → repeat
```

- Default max **3 automatic rounds**. Stop after 3 and report unresolved issues with evidence; let the user decide whether to continue.
- Do not fix `low` polish items while a gate/critical/high issue is open.
- After fixing, confirm no functional regression (run project tests).
- Batch related fixes per round to save tokens.

## 4. Reporting each round

| Round | Before verdict/score | Fixes applied | After verdict/score | Remaining issues |
|---|---|---|---|---|
| 1 | ... | ... | ... | ... |

## 5. Updating baseline after accepted change

1. User explicitly accepts the new UI.
2. `pde baseline update <url|file> --approve`.
3. Record decision (`.pde/decisions/`).
