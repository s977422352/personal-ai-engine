# Workflow: Interface Redesign (Full mode)

Use when redesigning an existing interface, whole app or a core business surface.

## A. Scan & baseline

1. `pde status --json`; read existing `DESIGN.md`, tokens, components, `.pde/decisions/`.
2. Map current pages/routes, key user tasks, business logic & permission boundaries, existing tests.
3. Capture **baseline screenshots** before any change: `pde baseline save <url|file>` (per key page/viewport). Record baseline in `.pde/screenshots/baseline/`.
4. Diagnose current problems using `pde review <url|file>`; list what works and must be preserved (identity, copy, function).

## B. Research

1. `pde search "<product type + pain point>" --design-system`.
2. Targeted domain searches; `pde search "<keywords>" --json` for references + preferences.
3. Existing project spec takes precedence over global defaults; note conflicts.

## C. Three independent directions

Produce ≥3 substantive directions. In redesign, the incumbent look is evidence and anti-reference — choose a replacement direction rather than polishing halfway. Build prototypes in an isolated branch/temp dir. Get user confirmation before implementing a major direction (or record autonomous decision if pre-authorised).

## D. Spec update

Update `DESIGN.md` incrementally (new direction + migration notes). Keep a mapping old token → new token. Update component rules, acceptance criteria, forbidden patterns. Document what is intentionally kept.

## E. Implement without breaking behaviour

1. Preserve business logic, data models, permissions, API contracts, route params, analytics events, test ids where tests rely on them.
2. Reuse existing components where possible; refactor visuals via tokens/class layers before rewriting components.
3. Handle all states (loading/empty/error/disabled/long text/i18n).
4. No unnecessary framework migration.
5. Desktop shells: verify real desktop runtime in addition to browser.

## F. Review & regression

1. `pde review` on each key page with `--visual-findings`.
2. Functional regression: run existing tests (`.pde/config.yaml test_entries` / project test command).
3. Compare with baseline (`report.evidence.baseline_diff`); pixel changes are expected in a redesign — they are review signals, not automatic failures. **Do not update baseline automatically**.
4. Fix loop: max 3 rounds, priority by severity.

## G. Capture

After user acceptance:
- `pde baseline update <url|file> --approve` for the redesigned pages (explicitly approved only).
- Store decision record `.pde/decisions/NNNN-redesign.json` (chosen direction, rejected ones, rationale, migration notes).
- Ask user before adding any accepted preference to global taste (`pde learn add ... --status confirmed`).
