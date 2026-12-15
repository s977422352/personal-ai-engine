# Changelog

All notable changes to Personal Development Engine (DevEngine). Format: Keep a Changelog; SemVer.

## [1.1.2] - 2026-12-15

### Added / Fixed (machine-local adapter control)
- **Machine-local adapter opt-out**: `config/local.yaml` → `adapters.disabled: [codex]` (example added). `devengine sync` skips disabled adapters and cleans any previously managed `DEVENGINE` block and Skill link owned by DevEngine; `devengine doctor/status` report `disabled`.
- **Per-client skill targets**: OpenCode now installs to `~/.config/opencode/skills/personal-development-engine` (no longer shared `~/.agents/skills`); new `zcode` adapter installs to `~/.zcode/skills/personal-development-engine`. This keeps a disabled client's discovery paths untouched.
- **Symlink cleanup normalization**: `sameLinkTarget()` compares `realpathSync` targets so macOS `/var` ↔ `/private/var` path aliases no longer prevent removing our own links during cleanup/uninstall.
- Tests: stability suite extended 28 → 29 (`P2-11` adapters.disabled: Codex skipped + cleaned, Claude/ZCode/OpenCode own dirs, doctor reports disabled); copy-mode test updated for independent targets; machine-local `config/local.yaml` excluded from test repo copies. Suites: stability 29/29, DevEngine acceptance 14/14.

## [1.1.1] - 2026-12-15

### Fixed (second-round review closure, P0/P1)
- **UI review necessity is derived, not assumed**: `quality.js` now evaluates `ui_scope` project config (`required` / `auto` / `not_applicable`), current change/version scope text (UI keywords), and detected UI source files (`.html/.css/.vue/.svelte`, UI paths or JSX/TSX/CSS-in-JS markers). Without `--ui`/`--import-pde-report`, a UI-required project gets `pde_visual=incomplete` instead of `not_applicable`; backend-only projects can use `--no-ui` or `ui_scope: not_applicable`.
- **Complete PDE visual acceptance loop**: `devengine review --visual-findings <file.json>` forwards findings to PDE (evidence-backed subjective criteria complete coverage → PDE verdict `pass` → G5 pass). `--import-pde-report <report.json>` imports and strictly validates an existing PDE report. `pde.js` review passes CLI flags before `--json`.
- **validateReviewEvidence hardened**: verifies report schema_version, check array/ids/required flags, recomputes overall status/passed/exit_code from checks (rejects forged status=pass), enforces current-policy required checks (tests, required tools, independence, UI review — re-evaluating UI necessity against current state), verifies check execution evidence (tests command/exit=0, builtin secret hits empty, pde verdict/coverage/target/gates), re-validates imported PDE report + screenshots, and re-checks code + requirements + policy snapshots + config_used.
- **Triple evidence snapshots** (`snapshot.js` schema v2): each review stores `code` (git commit/branch + content fingerprint), `requirements` (OpenSpec specs/proposal, DESIGN.md, version scope, active/current change), and `policy` (normalized effective quality policy). Engine-owned dirs are excluded; custom report output inside the project is auto-excluded via `excluded_rel_paths`. Degradation is explicit: `max_files` truncation, large-file size+mtime hashing, unreadable-file fallback recorded in `code.degradation`. Requirements or policy drift invalidates G5.
- **G6 revalidation at status check**: `gateStatus()` re-checks release checklist existence, content sha256 against approval record, checklist validity, G5 validity, and code/requirements snapshots; any drift marks G6 `invalidated` with reasons.
- **Waiver scoping**: G5/G6 `waived` records now embed `applicable_code` and `applicable_requirements` snapshots plus `code_snapshot` / `requirements_snapshot`; code changes, spec/scope changes or version-scope edits invalidate the waiver (`invalidated`), never silently treated as passed.
- `PDE report` staleness now compares report `reviewed_at` with latest project code mtime (75ms tolerance) and screenshot file existence/size.
- Tests: stability suite extended 21 → 28 (P0-1g/1h/1i/1j, P1-4/5/6) covering UI necessity, visual-findings closure, PDE report import/tamper/staleness, evidence validation, triple snapshots/degradation, G6 revalidation, waiver scoping. All suites pass: stability 28/28, DevEngine acceptance 14/14, PDE acceptance 14/14.

### Known limitations (v1.1.1)
- UI necessity/spec scope detection is heuristic (keywords + file patterns) and intentionally conservative; explicit `ui_scope` config or `--no-ui` overrides it.
- Existing v1.1.0 review reports lack requirements/policy snapshots and are rejected by the hardened G5 validator — re-run `devengine review` once.

## [1.1.0] - 2026-12-15

### Fixed (stability / round-1 architecture review)
- **Quality aggregation rewritten to a unified check contract** (`scripts/lib/quality.js`): every check is `pass | fail | incomplete | not_applicable | error`; overall status is `fail` > `error` > `incomplete` > `pass`; exit code 0 only on `pass`. Fixes false-positive pass when PDE unavailable, PDE output unparseable, PDE verdict `fail`/`needs_work`/`needs_visual_review`, coverage below required `quality.pde.min_coverage` (default 1.0), required tests missing, installed required tools skipped, external tool timeout/error, or corrupted `.devengine/project.yaml` (previously silently fell back to defaults).
- **Evidence-driven gates** (`scripts/lib/handoff.js`): `gate G5 passed` requires a validated review report JSON whose code snapshot matches current code; free-text evidence rejected. `gate G6 passed` requires a completed release checklist (≥3 checked items, version/changelog, rollback plan) AND G5 passed/waived and snapshot unchanged. `G5`/`G6` cannot be silently skipped. Manual waivers use `status=waived` with mandatory `--authorized-by --reason --risk --scope --expires` (expiry → `expired`), recorded in decisions; never disguised as passed. `phase release` requires G5 passed/waived; `phase feedback` requires G6 passed/waived/intentionally_skipped (override `--force`).
- **Code snapshot binding** (`scripts/lib/snapshot.js`): captures git commit/branch + sha256 content fingerprint over project code (uncommitted & untracked changes included; engine-owned dirs excluded). Review reports embed `code_snapshot`; `resume` detects mismatch, marks G5 `invalidated` and warns; G5 must be re-earned after code changes. Non-git projects fall back to filesystem fingerprint.
- **Context consistency & recovery**: `devengine state check [--fix]` detects OpenSpec tasks.md ↔ state.yaml ↔ handoff.yaml ↔ AGENTS.md divergence, multiple active changes, stale snapshots; `--fix` reconciles from OpenSpec and refreshes handoff. `devengine state repair` backs up & rebuilds corrupted state.yaml. Corrupted state/project.yaml are reported, never silently overwritten. All state mutations use an exclusive file lock (8 concurrent writes tested).
- **Safe installs & writes**: `sync` no longer overwrites unmanaged same-name skill directories or foreign symlinks (skips with reason); `atomicWrite` preserves symlink targets; path-qualified backup names; `update` preserves private knowledge stores (`engines/knowledge/*.yaml`) and `config/local.yaml`.
- **Test-command execution without shell**: project-configured `test_command` parsed and executed without shell (shell metacharacters and `$()` rejected, `rejected` → error check); timeout detection for tools/tests.
- **Monorepo manager** (`~/personal-ai-engine/bin/pai.js`): new public monorepo checkout with `pai status|doctor|sync|install|update|uninstall`, subsystem resolution env > monorepo sibling > standalone `$HOME`, reproducible `npm ci --ignore-scripts` install. PDE and DevEngine CLI auto-discover a sibling PDE/DevEngine installation (env still wins).
- **Private taste data separated from public repo** (PDE): taste store moved to `${PDE_STATE_DIR:-~/.pde}/preferences/` with automatic migration from legacy `preferences/` location and `.gitignore` protection; neutral calibration pack added (`preferences/calibration/`).
- **Cross-platform CI**: GitHub Actions matrix ubuntu/macos/windows × Node 22.20.0 with locked dependency install, Playwright Chromium headless shell, Chinese/space path checks, copy-mode sync/uninstall, all test suites; Windows `.cmd`/junction fallbacks in tests and tools.

### Added
- `tests/stability-tests.js`: negative/regression tests reproducing the architecture-review findings (0/20 before first-round fixes → 20/20 after; extended to 28 in v1.1.1).
- `docs/ab-experiment.md` + `tests/ab-experiment/{tasks.json,run-session.js,evaluate.js}`: real A/B experiment framework for 3 product types with independent contexts, usage capture, functional checks, PDE review and blind human evaluation (runs pending model quota).
- `docs/stability-review-report.md` with before/after comparison, fixes, verification evidence, remaining limits.
- `docs/evidence/client-verification/README.md`: honest record of real client session attempts (ZCode loaded skills; Codex executable restored 0.177.4 but hit account usage limit; Claude Code initialized but gateway 503; others not installed).

### Changed
- Review report schema v2: top-level `status` (`pass|fail|incomplete|error`), `checks[]`, `passed`, `exit_code`; `verdict` kept as alias of `status`. README/prompts/workflows updated accordingly.
- DevEngine `pdeHome()` resolves sibling `../personal-design-engine` (or nested) before `$HOME` default; `PDE_HOME`/`DEVENGINE_HOME` env overrides always win.

### CI fixes discovered during GitHub Actions runs
- CRLF-safe `SKILL.md` frontmatter parsing (Windows `git checkout` autocrlf); `.gitattributes` enforces LF for shell/markdown and CRLF for `.cmd`.
- Windows `HOME` handling in tests & `os.homedir()` fallback; `pathToFileURL`/`fileURLToPath` for `file://` targets; Playwright headless-shell cache discovery on macOS/Linux/Windows (`LOCALAPPDATA`, `XDG_CACHE_HOME`).
- Windows `cmd.exe /s /c` quoting for npm-style test commands with verbatim arguments; `path.delimiter` in tests.
- Copy-mode sync idempotency and recognition of shared identical skill copies (codex/opencode share `~/.agents/skills/...`).
- CI error annotations (`::error`) in test runners; GitHub Actions matrix passes on Ubuntu, macOS, Windows (run 49514134785).

### Known limitations (v1.1.0)
(CI run 49514134785 at a5418f6 passed Ubuntu/macOS/Windows; see v1.1.1 entry for subsequent closure fixes.)
- Real cross-client conversational E2E still incomplete: Codex blocked by account usage limit, Claude Code blocked by third-party gateway 503, Cursor/OpenCode/Gemini/Copilot not installed as executables. Only ZCode session skill loading verified.
- CI workflow verified on GitHub Actions: Ubuntu/macOS/Windows all pass (run 49514134785).
- A/B experiment framework ready; real runs not executed (no model quota) → no performance/token conclusions claimed.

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
