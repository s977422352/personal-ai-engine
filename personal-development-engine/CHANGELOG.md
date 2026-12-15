# Changelog

All notable changes to Personal Development Engine (DevEngine). Format: Keep a Changelog; SemVer.

## [1.0.0] - 2026-12-15

### Added
- **DevEngine repository** at `~/personal-development-engine` (`DEVENGINE_HOME` overridable), Node ≥18 core, zero global dependencies.
- **`devengine` CLI** (`bin/devengine`, `bin/devengine.cmd`, `scripts/lib/cli.js`): `init`, `route`, `status`, `resume`, `doctor`, `scope` (+ change requests + version DoD), `gate`, `phase`, `task`, `issue`, `change` (OpenSpec passthrough), `review`, `adr`, `learn` (knowledge + engineering preferences), `sync`, `validate-skill`, `mcp`, `update`, `rollback`, `uninstall`.
- **Mode router** (`scripts/lib/router.js`): `explore | quick | standard | full | rescue | skip`, explicit user override, UI delegation to PDE (PDE parser + fallback union).
- **OpenSpec v2.4.1 vendored backend** (`vendor/tools`, MIT, exact pin, package-lock, telemetry disabled via adapter env + global config) with thin adapter `scripts/lib/openspec.js` and `devengine change` passthrough.
- **Persistent project memory & cross-model handoff**: canonical `.devengine/state.yaml`, `.devengine/handoff.yaml`, `AGENTS.md` managed snapshot; `devengine resume --json` tiered context; staleness warnings.
- **Scope control**: unified 5-bucket backlog + change requests with 10-dimension impact analysis; approval required to enter current version; Definition of Done per version.
- **Stage gates G0–G7** with evidence/blockers; non-waterfall; `devengine gate`.
- **Quality orchestrator** (`scripts/lib/quality.js`): built-in secret/TODO scan, optional installed tools (ruff/semgrep/gitleaks/trivy), configured test execution, PDE visual review delegation, explicit review independence, verdicts `pass|pass_with_gaps|blocked`.
- **PDE bridge** (`scripts/lib/pde.js` + `engines/design/adapter.yaml`): references existing PDE CLI/skill; zero copied design knowledge/taste; explicit degradation when PDE unavailable.
- **Cross-agent adapters** for Claude Code, Codex, Cursor, OpenCode, Gemini CLI, GitHub Copilot, generic; managed `DEVENGINE` blocks coexisting with `PDE` blocks; path-qualified backups.
- **Knowledge store** (`engines/knowledge/store.yaml`, `preferences.yaml`): scope project/global × status verified/unverified; global verified requires evidence; project/global promotion; separation from PDE aesthetic taste.
- **Workflows** (explore, quick, standard, full, rescue, review, release, scope-change, handoff), **policies** (engineering discipline 15 rules, security & release, knowledge & privacy, agent context), **templates** (IDEA, RESEARCH, USER-FLOWS, ARCHITECTURE, ROADMAP, RELEASE-CHECKLIST, RETROSPECTIVE, ADR, TEST-PLAN, change-brief).
- **Docs**: methodology research (15 methods), open-source survey & comparison (Spec Kit/OpenSpec/Superpowers/BMAD/GSD + security tools), architecture, usage, prompts, operations, limitations/roadmap, test report, implementation log.
- **Tests**: scenario A–J acceptance suite (`tests/run-tests.js`).

### Known limitations (v1.0.0)
- OpenSpec project-level AI integration files (project `.claude/skills/openspec-*` etc.) are NOT installed by default (`--tools none`); DevEngine Skill invokes the vendored OpenSpec CLI directly to avoid competing skills. Many OpenSpec skills are available via `devengine change` only.
- Codex CLI runtime still unverified (missing native optional dependency on this machine); Gemini CLI/Copilot not installed. Config paths validated by filesystem/discovery evidence only, not conversation-level E2E except ZCode skill loading.
- Optional security tools (ruff/semgrep/gitleaks/trivy) not installed; review reports them as gaps. `semgrep --config auto`/`trivy` would require network when installed.
- Spec Kit alternative backend is documented only, not installed; no automatic converter between OpenSpec and Spec Kit.
- Windows/Linux not tested on real hardware.
