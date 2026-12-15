# Changelog

All notable changes to Personal Design Engine (PDE) are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.1.1] - 2026-12-15

### Added / Fixed (machine-local adapter control)
- **Machine-local adapter opt-out**: `config/local.yaml` → `adapters.disabled: [codex]` (example added). `pde sync` skips disabled adapters and cleans any previously managed `PDE` block and Skill link owned by PDE; `pde doctor/status/list` report `disabled`; `pde mcp install` skips them.
- **Per-client skill targets**: OpenCode now installs to `~/.config/opencode/skills/personal-design-engine` (no longer shared `~/.agents/skills`); new `zcode` adapter installs to `~/.zcode/skills/personal-design-engine`. This prevents other adapters from writing into directories scanned by a disabled client (e.g. Codex).
- **Symlink cleanup normalization**: `sameLinkTarget()` compares `realpathSync` targets so macOS `/var` ↔ `/private/var` (and other aliased prefixes) no longer prevent removing our own links during disabled-adapter cleanup/uninstall.
- Tests: added acceptance test 17 (`adapters.disabled` skips + cleans Codex, leaves no `~/.agents/skills` write-back, Claude/ZCode/OpenCode use own dirs, doctor reports disabled). Suite: 15/15.

## [1.1.0] - 2026-12-15

### Fixed / Changed (stability round-1)
- **Private taste data separated from the public repository**: canonical store moved to `${PDE_STATE_DIR:-~/.pde}/preferences/taste-profile.yaml` (+ generated `personal-taste.md`); legacy files under `preferences/` are auto-migrated on read and git-ignored. `pde learn list --json` now returns `store_path`, `storage: state_dir`, `in_public_repo: false`.
- **Neutral aesthetic calibration pack** added under `preferences/calibration/` (README + two comparison samples `pair-a.html` high-density console vs `pair-b.html` low-density card workbench); no personal preference data included.
- **Safe skill installation**: `pde sync` never overwrites an existing unmanaged real directory or a foreign symlink (skips with reason); managed copies still update. Path-qualified backup names for managed instruction files.
- **Symlink-preserving atomic writes**: `atomicWrite` writes through symlink targets instead of replacing the link.
- **Browser discovery** extended for Playwright chromium headless-shell caches on macOS/Linux/Windows (CI-friendly).
- Tests updated for private taste storage; version-agnostic update/rollback test.

## [1.0.0] - 2026-12-15

### Added

- **Core engine** at `~/personal-design-engine` (overridable with `PDE_HOME`), Node.js >= 18, zero global npm dependency at runtime.
- **`pde` CLI** (`bin/pde`, `bin/pde.cmd`, `scripts/lib/cli.js`) implementing:
  - `init`, `doctor`, `status`, `list`, `sync`, `parse`, `search`, `review`, `baseline`, `learn`, `workflow`
  - `update check|apply|list`, `rollback`, `uninstall --yes`, `validate-skill`, `mcp status|install|remove`
- **Open Agent Skills compliant Skill** `skills/personal-design-engine/SKILL.md` with bilingual triggers, progressive loading (4 tiers), priority contract, anti-slop rules, scoring rubric, degradation rules.
- **Unified workflows**: `new-project`, `redesign`, `component-design`, `design-review`, `visual-regression`, `design-learning`.
- **Knowledge base**: design-systems overview, AI anti-patterns governance, WCAG checklist, typography system, semantic color, interaction patterns, product-type patterns (dashboard/marketing/desktop/mobile).
- **Templates**: `DESIGN.md`, `design-brief.md`, `design-tokens.json`, `acceptance-criteria.md`, `review-report.md`.
- **Personal taste system**: YAML store + generated Markdown summary + CLI add/list/confirm/reject + statuses `confirmed` / `inferred` / `principle` + product-type scoping + confidence/source/timestamps.
- **Cross-agent adapters** (definitions + managed install): Claude Code, Codex, Gemini CLI, Cursor, OpenCode, GitHub Copilot, generic AGENTS.md. Managed-block global instructions, backups, symlink with copy fallback, state tracking in `~/.pde/adapters.json`, idempotent sync, non-destructive uninstall.
- **Visual verification**: vendored `playwright-core` 1.66.0 + `axe-core` 4.14.1 + `pngjs` 7.0.0 + `pixelmatch` 8.0.0; multi-viewport screenshots, DOM metrics, console/page errors, accessibility audit, screenshot baseline & pixel diff, static fallback when no browser.
- **Design tooling**: vendored `impeccable` 4.13.16 (detector) and `@google/design.md` 0.5.0 (DESIGN.md lint/export/diff); vendored UI UX Pro Max v2.15.0 offline search DB; vendored 134 `awesome-design-md` packs; Agent Skills spec reference.
- **100-point review rubric** with objective/visual/user evidence separation, non-compensatory gates, 85 recommended target, max 3 fix rounds, coverage tracking, evidence requirement for visual findings.
- **Versioning & safety**: git repo, dependency lock with sources/licenses/commits, backups in `~/.pde/versions/`, update apply with backup + doctor smoke test, rollback, uninstall preserving preferences/repo, local config override.
- **Acceptance tests** and comparative experiment evidence under `tests/` and `docs/evidence/`.

### Known limitations (v1.0.0)

- Codex CLI npm shim missing native optional dependency on this machine (`@openai/codex-darwin-arm64`) → adapter registered per documented path, runtime invocation pending verification.
- Visual review by a vision-capable model is not automated by CLI; subjective criteria require a vision model or user with screenshot evidence. Total score coverage is reported transparently.
- On this machine, the existing UI UX Pro Max skill at `~/.agents/skills/ui-ux-pro-max` is an older version (67 styles vs upstream v2.15.0 with 80 styles/194 product profiles). It was **not overwritten**; PDE uses its own vendored v2.15.0 copy. User may upgrade the standalone skill with `npx ui-ux-pro-max-cli@latest init --ai claude` if desired.
- The comparative A/B experiment uses deterministic hand-authored HTML (same brief, same budget by construction) rather than two full LLM agent runs, so token consumption comparison is structural rather than metered.
