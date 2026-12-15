# Degradation Behaviour

| Missing capability | Behaviour |
|---|---|
| DevEngine CLI unavailable | Tell user; work from project `.devengine/`, `openspec/`, `DESIGN.md`, README; update state files manually only if unavoidable and say so |
| OpenSpec CLI unavailable | `devengine change` reports unavailable; still read existing `openspec/` markdown directly; do not silently create a competing spec system |
| PDE unavailable (`$PDE_HOME` missing) | Tell user explicitly; UI/UX falls back to project `DESIGN.md` + existing conventions; `devengine review --ui` reports degraded and does not claim visual verification |
| Optional tools missing (ruff/gitleaks/semgrep/trivy) | Reported as gaps in `review.missing_checks`; built-in secret scan still runs; never reported as pass |
| Test command not configured | `review --run-tests` records tests not run; verdict cannot be `pass` (at best `pass_with_gaps`) |
| No network | Core works offline: OpenSpec vendored, PDE local, Node only. `semgrep --config auto`/`trivy` may require network; recorded as gaps/failures |
| No vision-capable model | PDE report verdict will be `needs_visual_review` with partial score; do not invent subjective visual scores; list pending criteria |
| Independent review not possible | `review.independence.independent_review_completed=false` with explicit note; never claim independent review done |
