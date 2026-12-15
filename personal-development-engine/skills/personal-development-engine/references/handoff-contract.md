# Cross-Model Handoff Contract

Authoritative state files:
- `<project>/.devengine/state.yaml` — mode, phase, gates, current_version scope, completed/in_progress tasks, known_issues, risks, blockers, decisions, next_action, last_review, last_test, change_requests.
- `<project>/openspec/specs/` + `openspec/changes/<id>/` — requirements/tasks owned by OpenSpec (DevEngine references only).
- `<project>/.devengine/handoff.yaml` — generated resume snapshot (tiered context + warnings).
- `<project>/AGENTS.md` — managed `DEVENGINE:HANDOFF` snapshot for agents that read AGENTS.md first.

Recovery steps after model switch / new session / compaction / interruption:
1. Load `personal-development-engine` skill (global rules).
2. Run `devengine resume --json` in project root (or read `.devengine/handoff.yaml` if CLI unavailable).
3. Load only what the current task needs: project config → state/current change → relevant code/architecture → history on demand.
4. Check `warnings` (stale state, missing in_progress, old review, blind spots) and `next_action`; if missing, ask user or derive from state.
5. Continue work; update state at each checkpoint and re-run `devengine resume` to refresh handoff files.
Never rely solely on chat summaries as project memory.
