# AGENTS.md — Personal Development Engine (DevEngine) working agreement

This repository **is** DevEngine, the upper software-development lifecycle system. It references **Personal Design Engine (PDE)** at `~/personal-design-engine` for all UI/UX design; PDE is an independent subsystem and is never duplicated or rewritten from here.

## Single sources of truth

- Core rules & routing: `skills/personal-development-engine/SKILL.md` + `references/` + `workflows/` + `policies/`.
- Engines: `engines/<module>/README.md` (module responsibilities); `engines/design/adapter.yaml` is the **only** design integration point.
- Spec backend: vendored `@fission-ai/openspec` 2.4.1 (`vendor/tools`), pinned in `config/dependency-lock.json`. `scripts/lib/openspec.js` is a thin CLI adapter — do not reimplement spec parsing/validation/archive.
- Never copy PDE knowledge (`personal-design-engine/knowledge/`), PDE taste data, or PDE templates into this repo. Reference them via the adapter.
- Project runtime state lives in the target project's `.devengine/` + `openspec/`, never in this repo.

## Editing rules

1. Skill frontmatter must stay valid Agent Skills spec (name matches dir, lowercase-hyphen, description ≤1024 chars). Run `devengine validate-skill`.
2. New global agent configuration writes must use backups + `<!-- DEVENGINE:BEGIN … -->` / `<!-- DEVENGINE:END -->` blocks. **Never** alter `PDE:BEGIN/END` blocks or PDE skill links. `devengine sync` and `devengine uninstall` must stay idempotent and preserve user content/PDE config.
3. No auto-upgrade, no telemetry (OpenSpec is forced `OPENSPEC_TELEMETRY=0`), no auto-publishing to remote/production, no uploading project source/screenshots/knowledge.
4. Optional tools (ruff/semgrep/gitleaks/trivy) are detected, never auto-installed; missing tools are gaps, not passes.
5. Never claim test/review success without real execution evidence; independent review must be explicitly declared.
6. Keep core offline: Node + vendored OpenSpec + optional PDE local. New network dependencies are opt-in only.
7. When changing behaviour, update docs and add tests under `tests/`; bump `VERSION` + `CHANGELOG.md`; re-lock dependencies when vendored tools change.

## Verification before claiming done

```bash
devengine validate-skill
devengine doctor
node tests/run-tests.js
```

Never fabricate cross-client/cross-model runtime results; mark unverified client scenarios honestly.
