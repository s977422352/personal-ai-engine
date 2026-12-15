# PDE Quantitative Acceptance Rubric

## Default 100-point scale

| Criterion | Key | Default weight | What it measures |
|---|---|---:|---|
| Visual consistency | `visual_consistency` | 20 | Token usage, spacing/type/border consistency, component states, palette discipline |
| Information hierarchy | `information_hierarchy` | 15 | Primary task clarity, scan path, heading hierarchy, visual weight distribution |
| Space & layout | `space_and_layout` | 15 | Alignment, grid, whitespace rhythm, overflow/clipping, responsive structure |
| Interaction efficiency | `interaction_efficiency` | 15 | Steps to task, affordance clarity, keyboard/focus, feedback, loading states |
| Typography | `typography` | 10 | Scale, line-height, measure, font choices, long-text handling |
| Visual craft | `visual_craft` | 10 | Detail finishing, imagery/icon quality, elevation, originality vs template |
| Responsive & edge states | `responsive_and_edge_states` | 10 | Breakpoints, overflow, empty/error/loading/disabled/long text |
| Accessibility | `accessibility` | 5 | Contrast, labels, keyboard, focus, semantics, axe violations |

Weights can be overridden per project (`.pde/config.yaml` → `review.weights`) or via built-in hints for `dashboard` / `marketing` / `mobile` in `config/defaults.yaml`. Weighted average is normalised over whichever criteria have scores.

## Three evidence classes — never mix them silently

1. **Objective / automatically detectable**: axe-core violations, horizontal overflow px, heading skips, missing labels/alt, tiny targets, console/page errors, Impeccable static detector rules, `DESIGN.md` lint, screenshot pixel diff. Produced by `pde review`.
2. **Subjective / vision-model assisted**: hierarchy quality, visual polish, aesthetic coherence, perceived density. **Must** carry a real screenshot path and concrete evidence; `pde review` rejects visual findings without `evidence.screenshot`.
3. **Must be confirmed by the user**: personal taste fit, brand/mood preference, acceptable vs rejected direction. Never inferred from a single choice.

If a criterion has no evidence, it stays `待视觉/人工补全` (`null`), and `scoring.score_coverage_weight` drops below 1.0. Do not invent a number to make the total look complete.

## Gates (non-compensatory)

The verdict is `fail` regardless of total score when any gate triggers:

- any **critical** accessibility finding (if `fail_on_critical_accessibility`), e.g. axe critical violation;
- horizontal overflow > 1px (if `fail_on_horizontal_overflow_px`);
- any **critical** severity finding;
- optional: console errors, screenshot baseline mismatch (configurable).

Verdicts: `pass` (≥ target, full coverage, only low issues), `pass_with_notes` (≥ target, full coverage, medium issues), `needs_visual_review` (objective checks clean or acceptable but coverage < 100% — subjective criteria still need a vision model or user with screenshot evidence), `needs_work` (< target or high issues), `fail` (gate/critical), `incomplete` (no criteria scored).

**Target: 85/100 is a recommended quality goal, not an objective design certification.** State this disclaimer whenever you report a score.

## Fix-loop rules

1. Sort findings: `critical` → `high` → `medium` → `low`.
2. Fix only actionable findings; do not gold-plate `low` items before gates are clear.
3. Re-run `pde review` after fixes (new run directory, same target).
4. Default maximum **3 automatic rounds**. After 3 rounds, output unresolved issues with evidence and let the user decide.
5. Screenshot regression: baseline diff flags `changed` pixels as **info** unless project config sets `fail_on_screenshot_baseline_mismatch`. Never update baseline automatically — requires `pde baseline update <target> --approve`.
