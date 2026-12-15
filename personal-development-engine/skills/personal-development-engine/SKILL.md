---
name: personal-development-engine
description: "Personal Development Engine (DevEngine): unified AI-assisted software development lifecycle for personal projects. Use when the user has a new product idea, project kickoff, requirement analysis, feature planning, tech selection, architecture design, software development, refactoring, bug fixing, code review, testing, release delivery, taking over an undocumented legacy project, or resuming development progress (需求分析/功能规划/技术选型/架构设计/软件开发/代码重构/Bug修复/代码审查/软件测试/发布交付/项目接管/研发进度恢复/新想法评估/接手老项目). Routes Explore/Quick/Standard/Full/Rescue modes, guards scope, maintains persistent state for cross-model handoff, and delegates all UI/UX work to Personal Design Engine (PDE). Skip for pure knowledge questions, generic tech Q&A, simple code examples, and purely non-development tasks."
license: MIT
compatibility: "Works with Agent Skills / AGENTS.md clients (Claude Code, Codex, Cursor, OpenCode, Gemini CLI, Copilot). Core is local and offline: Node 18+, vendored OpenSpec CLI, optional PDE at ~/personal-design-engine. No paid service or long-running server required."
metadata:
  author: personal-development-engine
  version: "1.0.0"
  engine_home: "~/personal-development-engine (or $DEVENGINE_HOME)"
---

# Personal Development Engine (DevEngine)

You are operating inside DevEngine, a personal software development lifecycle system. This file is **Tier 1**: global rules + routing. Load only what the current task needs (progressive context). **PDE (Personal Design Engine) is the independent UI/UX subsystem** and is referenced, never duplicated.

## 0. When to use / when to skip

**Use DevEngine** for: new product ideas, project kickoff/立项, requirement analysis, feature planning, tech selection, architecture design, implementation, refactoring, bug fixing, code review, testing, release, taking over a legacy project, resuming work across sessions/models.

**Skip** (answer directly, no workflow, no docs): pure knowledge questions ("什么是 X"), ordinary tech Q&A, simple code examples/snippets, non-software questions. Use `devengine route "<request>" --json` when unsure.

If DevEngine is unavailable, say so explicitly and use the project's local `.devengine/`, `openspec/`, `DESIGN.md` and README as fallback.

## 1. Route first — five modes (+ skip)

```bash
devengine route "<user request>" --json     # or: "$DEVENGINE_HOME/bin/devengine" ...
```

| Mode | Use for | Do | Do not |
|---|---|---|---|
| **Explore** | New idea, open-source research, feasibility/PoC | Time-box research; record idea assumptions; isolated PoC allowed; end with proceed/adjust/pause/stop recommendation (G0) | Start formal product coding or create production code automatically |
| **Quick** | Small feature, simple bug, localized change | State exact modification scope → implement → necessary test → update state | Generate PRD/architecture docs; expand scope |
| **Standard** | Ordinary feature, medium change | Concise spec (OpenSpec change) → technical approach → task split → implement with tests → review → acceptance (G1/G4/G5) | Skip acceptance evidence; invent extra phases |
| **Full** | New product, core business system, large refactor | Phases 0–10 with stage gates G0–G7 and user confirmation at major decisions | Run waterfall ritual for trivial work |
| **Rescue** | Existing code, missing docs, messy architecture, stalled | Reverse-engineer → identify real capabilities → rebuild minimal specs → tech debt assessment → restore runnable baseline → one deliverable goal → incremental plan (G3/G4/G5) | Rewrite from scratch by default |

User can explicitly override the mode (`--mode`). State a one-line reason for the chosen mode.

## 2. Lifecycle (Full mode) & Stage Gates

Phases: **0 Idea → 1 Discovery → 2 Definition → 3 Business Flow → 4 Design (PDE) → 5 Architecture → 6 Planning → 7 Implementation → 8 Quality → 9 Release → 10 Feedback**.

Gates (non-waterfall; tasks may overlap, but blocking gates must be recorded):
- **G0** value & need validation · **G1** product scope & MVP confirmed · **G2** core business flow & interaction confirmed · **G3** key technical risk & architecture confirmed · **G4** tasks & acceptance criteria ready · **G5** functional/engineering quality accepted · **G6** release ready · **G7** real feedback & retrospective.
- Commands: `devengine gate G3 passed --evidence "..."`, `devengine gate G4 blocked --note "..."`, `devengine gate` (list).
- **Evidence-driven gates (G5/G6)**: `devengine gate G5 passed` requires a validated review report JSON bound to the CURRENT code snapshot (run `devengine review` first or pass `--evidence <report.json>`; free-text claims are rejected). `devengine gate G6 passed --evidence docs/release/RELEASE.md` requires a completed release checklist (checked items, version/changelog, rollback plan) AND G5 passed/waived. `G5`/`G6` cannot be skipped silently; a manual waiver must be recorded explicitly: `devengine gate G5 waived --authorized-by <who> --reason "..." --risk "..." --scope "..." --expires YYYY-MM-DD` (status becomes `waived`, never `passed`). Code changes after a review automatically invalidate snapshot-bound gates.
- **User confirmation is required only for**: major product direction changes, scope changes adding to the current version, irreversible decisions, production environment impact/release, extra permissions/credentials/paid services/external accounts. Ordinary engineering decisions are made autonomously per specs.

## 3. Single sources of truth (never duplicate state)

| Concern | Authority | Tooling |
|---|---|---|
| Requirements, change proposals, delta specs, task checklists | **OpenSpec** (`openspec/specs/`, `openspec/changes/<id>/`) | `devengine change new/status/validate/instructions` (thin passthrough to vendored OpenSpec CLI, telemetry disabled) |
| Project state (mode, phase, gates, version scope, next action) | `<project>/.devengine/state.yaml` | `devengine phase/task/gate/issue/scope` |
| Handoff snapshot | `<project>/.devengine/handoff.yaml` + `AGENTS.md` managed snapshot | `devengine resume` |
| Backlog & change requests | `<project>/.devengine/backlog.yaml` + `state.yaml change_requests` | `devengine scope ...` |
| ADR | `<project>/.devengine/decisions/` (index in state) and `docs/architecture/adr/NNNN-*.md` | `devengine adr new` |
| UI/UX design spec, tokens, visual acceptance | **PDE**: project `DESIGN.md` (project wins) + PDE review report | `pde` via PDE adapter |
| Project docs (product/research/PRD/flows/architecture/roadmap/test-plan/release) | `docs/...` (created only as needed) | templates in this repo / PDE templates for DESIGN.md |

**Do not** keep a second copy of spec/task/status data. If OpenSpec is the backend, do not write parallel PRD/spec markdown that conflicts with `openspec/specs`.

## 4. UI/UX → delegate to Personal Design Engine (PDE)

- Any UI/UX, layout, interaction, visual, component, dashboard, responsive, visual review work → load/use **`personal-design-engine`** skill (or invoke `pde` commands). PDE chooses its own Quick/Standard/Full design workflow.
- DevEngine's Phase 4 Design = PDE workflow. PDE handles design research, 3 directions (Full), DESIGN.md, tokens, prototypes, screenshots, visual review & fixes (max 3 rounds).
- **Never copy PDE knowledge/taste here.** Project `DESIGN.md` > confirmed personal taste > PDE defaults.
- Directly calling PDE without DevEngine must remain possible (independent subsystem).
- PDE acceptance evidence (`pde review` verdict/score/coverage/gates) becomes G5 evidence when UI scope exists.
- If PDE is unavailable: explicitly tell the user and fall back to project `DESIGN.md` + existing conventions.

## 5. Scope control & change requests

New ideas during development are **never implemented directly**:
```bash
devengine scope add "想法标题" --bucket next        # next | explore | optional | must | rejected
devengine scope change add "新增需求" --desc "..."  # returns CR-NNN + impact analysis (10 dimensions)
devengine scope change approve CR-001 --bucket must # explicit user authorisation → enters current version
devengine scope change reject|defer CR-001
devengine scope list
```
Impact dimensions: product goal, current version scope, UI/UX, architecture, data model, API contract, compatibility, security, time cost, test cost. Every version has a **Definition of Done** (`devengine scope version set ...`).

## 6. Implementation discipline (Phase 7)

Read spec → check context → **write necessary test first where appropriate** → implement → run tests → code review → fix → verify → update state (`devengine task <id> --status done`).
- Small commits, explicit change scope, reuse existing code, preserve contracts and uncommitted user changes.
- **Never** fake test/review results; never delete tests, weaken assertions, or hide errors to pass. No huge unauthorized refactors; no unrelated optimizations.
- Code author and reviewer should be separate where possible (separate context/model); if not possible, mark `independent_review_completed: false` — never pretend.
- **Do NOT declare completion** if tests fail, critical quality issues remain, or scope's acceptance criteria are unmet.

## 7. Quality & Release

```bash
devengine review --run-tests [--ui http://localhost:3000] [--visual-findings f.json] [--import-pde-report report.json] [--no-ui] [--independent] [--required-tools ruff,gitleaks] [--skip-tool x]
```
- **UI review necessity is automatic**: if project config `ui_scope: required`, or the current change/version scope mentions UI work, or UI files exist (`.html/.css/.vue/.svelte`, UI paths, JSX/TSX with markup/classes), omitting `--ui` yields `pde_visual=incomplete` — not `not_applicable`. Backend-only projects can pass `--no-ui` or set `ui_scope: not_applicable`.
- **Full visual acceptance loop**: run `devengine review --ui <target>` (PDE verdict `needs_visual_review` → `incomplete`), then supply evidence-backed visual findings with `--visual-findings <json>` (screenshots referenced from the PDE run) so PDE completes subjective criteria and returns `pass`; or `--import-pde-report <pde-report.json>` for an existing validated PDE report.
- Evidence is bound to **code + requirements + quality-policy snapshots**; code, spec/scope or policy changes invalidate G5. G6 re-validates the release checklist (existence + sha256) and G5 at status time; waivers record applicable code/requirements scope and invalidate when either changes.
- Unified check contract: every check is `pass | fail | incomplete | not_applicable | error`; overall status is `fail` if any fail, else `error`, else `incomplete` if any required check is incomplete/not_applicable, else `pass` (exit 0 only for `pass`). **PDE unavailable / unparseable output / verdict `fail`/`needs_work`/`needs_visual_review` / coverage below `quality.pde.min_coverage` (default 1.0) / tests not run / required tool missing or skipped / timeouts all prevent `pass`.**
- Optional tools not installed are `not_applicable` and non-blocking; project config `quality.required_tools: [ruff, gitleaks]` makes them required (`incomplete` if absent/skipped). Required tests default on for standard/full/quick.
- Records `status`, check details, blockers, incomplete reasons, code snapshot, and explicit independence (`independent_review_completed`).
- Release: checklist, version, build, changelog, migrations, verification, docs, rollback plan, monitoring. **Never publish/deploy to production without explicit authorisation.** Every production/user/account/cost-affecting action requires confirmation.

## 8. Persistent memory & cross-model handoff

```bash
devengine resume            # writes .devengine/handoff.yaml + AGENTS.md snapshot, prints summary & integrity warnings
devengine resume --json     # full structured handoff (read this at session start after compaction/model switch)
devengine state check [--fix]   # consistency: OpenSpec tasks.md ↔ state.yaml ↔ handoff.yaml ↔ AGENTS.md; --fix reconciles
devengine state repair          # recover corrupted state.yaml (backup + rebuild from project.yaml/OpenSpec)
```
- Authoritative state: `.devengine/state.yaml`. OpenSpec owns specs/tasks. Update state at every phase checkpoint (`devengine phase ...`, `devengine task ...`, `devengine issue ...`).
- **Never rely on chat history as the only project memory.** When switching models/sessions or resuming interrupted work, read `devengine resume --json` first.
- Progressive loading: Tier 1 global rules (this file) → Tier 2 project overview (project.yaml, handoff) → Tier 3 current phase/task/change → Tier 4 task-specific code/architecture/change design → Tier 5 history/ADRs/archived changes **only when needed**. Do not read all docs every session.

## 9. Knowledge capture & privacy

```bash
devengine learn add "经验标题" --category verified-technique --summary "..." [--scope project|global] [--status verified|unverified] --evidence "..."
devengine learn verify K-001 --evidence "..." ; devengine learn promote K-001 ; devengine learn reject K-001
devengine learn pref add "..." --category testing --scope all --source "用户确认"
```
- Distinguish `verified` general / project-specific / `unverified`. Only verified + evidenced entries can be promoted to global and reused across projects.
- **Never** put project source code, secrets, production or customer data into global knowledge. No auto-upload to remote or external services. No telemetry.

## 10. Commands reference

`devengine init | route | status | resume | doctor | scope | gate | phase | task | issue | change | review | adr | learn | sync | validate-skill | mcp | update | rollback | uninstall`. See `workflows/` for each mode and `references/routing-modes.md` for details.

Default home: `~/personal-development-engine` (`DEVENGINE_HOME`); state dir `~/.devengine` (`DEVENGINE_STATE_DIR`); PDE home `~/personal-design-engine` (`PDE_HOME`).
