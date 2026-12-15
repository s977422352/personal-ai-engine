# UI Acceptance Criteria — <Project / Feature>

> 目标：可执行、可量化、证据可追溯。总分 85 为建议质量目标，不是客观设计认证。

## 1. Evidence requirements (all required unless marked N/A)

- [ ] Real screenshots captured at 390px / 768px / 1440px (or platform equivalents) → paths:
  - mobile: `.pde/reviews/<run>/mobile-390.png`
  - tablet: `.pde/reviews/<run>/tablet-768.png`
  - desktop: `.pde/reviews/<run>/desktop-1440.png`
- [ ] `pde review` report path: `.pde/reviews/<run>/report.json`
- [ ] Desktop/mobile shell verification (if not pure web): window size, DPI/zoom, system font, scroll behaviour — evidence path:
- [ ] Existing automated tests run: command + result:
- [ ] Manual functional smoke: key paths exercised (list):

## 2. Hard gates (non-compensatory — fail regardless of score)

- [ ] No critical accessibility violations (axe-core `critical` = 0)
- [ ] No horizontal overflow (`overflow > 1px` = 0 at all target viewports)
- [ ] No horizontal clipping / overlapping primary content
- [ ] No functional regression (existing tests pass; primary task completes)
- [ ] No console/page errors on primary flow (if project enables gate, mandatory)
- [ ] DESIGN.md lint: 0 errors

## 3. Scored criteria (default weights; adjust per product type in .pde/config.yaml)

| Criterion | Weight | Evidence / score source | Target | Actual | Notes |
|---|---:|---|---:|---:|---|
| Visual consistency | 20 | tokens/spec audit + screenshot review | ≥ 17 | | |
| Information hierarchy | 15 | visual review (screenshot) | ≥ 13 | | |
| Space & layout | 15 | DOM metrics + visual review | ≥ 13 | | |
| Interaction efficiency | 15 | task walkthrough + visual review | ≥ 13 | | |
| Typography | 10 | DOM metrics + visual review | ≥ 8 | | |
| Visual craft | 10 | visual review (screenshot) | ≥ 8 | | |
| Responsive & edge states | 10 | multi-viewport screenshots + state check | ≥ 8 | | |
| Accessibility | 5 | axe-core + keyboard check | 5 | | |
| **Total** | **100** | | **≥ 85 (recommended)** | | |

Uncovered criteria must be marked `待视觉/人工补全`, not given invented scores.

## 4. State coverage checklist

- [ ] Default / hover / focus-visible / active / disabled / loading / error / selected
- [ ] Empty state (first-run & zero results)
- [ ] Error state (network failure, validation, permission denied)
- [ ] Long text / long labels / numeric overflow / i18n expansion
- [ ] Slow network / skeleton or progress feedback

## 5. Anti-pattern check (see references/anti-patterns-quick.md)

- [ ] No gradient text, purple-gradient background, card-in-card, pill spam, decorative icon noise, emoji icons
- [ ] Exceptions documented in DESIGN.md with rationale:

## 6. Preference & asset capture

- [ ] Decision recorded in `.pde/decisions/`
- [ ] User-confirmed preferences recorded globally only with explicit approval (`pde learn add ... --status confirmed --source ...`)
- [ ] Baseline updated only if user approved (`pde baseline update <target> --approve`)

## 7. Sign-off

- Reviewer (role/model):  
- User acceptance: [ ] accepted / [ ] accepted with follow-ups / [ ] rejected  
- Unresolved issues:
