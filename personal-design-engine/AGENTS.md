# AGENTS.md — Personal Design Engine (PDE) working agreement

This repository **is** the Personal Design Engine (PDE). When modifying PDE itself (not a product UI), follow these rules.

## The one authoritative source

- Core rules live in `skills/personal-design-engine/SKILL.md` and `skills/personal-design-engine/references/*`.
- Knowledge lives in `knowledge/`; workflows in `workflows/`; templates in `templates/`; defaults in `config/defaults.yaml`.
- `adapters/*` only register discovery/invocation for agent clients. **Never** copy core rules into adapters (except the short generic managed block, which must stay a summary pointing at the Skill).
- Vendored third-party code lives in `vendor/` and must be pinned in `config/dependency-lock.json` (source, version, commit, license, purpose).

## Editing rules

1. Keep the SKILL.md frontmatter valid per Agent Skills spec (`name` matches directory, lowercase-hyphen, `description` ≤ 1024 chars). Run `pde validate-skill`.
2. Any CLI behavior change must update `docs/` and add/adjust tests under `tests/`. Run `pde doctor` and the acceptance suite.
3. Do not silently overwrite existing user configurations: all global config writes go through backups + managed blocks (`<!-- PDE:BEGIN … -->`). `pde sync` and `pde uninstall --yes` must stay idempotent.
4. Never auto-upgrade dependencies or user installs without explicit confirmation; bump `VERSION` + `CHANGELOG.md` and re-lock.
5. No telemetry, no uploading project source/screenshots/preferences. Visual tests use isolated browser contexts.
6. Preserve the user's existing skills: never modify `~/.agents/skills/ui-ux-pro-max` or other third-party skills.
7. Keep core offline: knowledge search, Skill, references, templates and `pde review` (vendored tooling + local Chrome) work without network. New network dependencies are opt-in only.

## Where things go when adding capability

| Change | Location |
|---|---|
| Workflow / mode change | `workflows/`, `skills/personal-design-engine/SKILL.md` |
| Design knowledge | `knowledge/<area>/` |
| Project artifacts templates | `templates/` |
| Review rule / metric | `scripts/lib/review.js` + `references/scoring.md` |
| Screenshot capability | `scripts/lib/visual.js` |
| Agent discovery | `adapters/<agent>/adapter.yaml` (+ `pde sync`) |
| Personal taste schema | `preferences/taste-profile.yaml` + `scripts/lib/config.js` |
| Vendored tool or data | `vendor/` + `config/dependency-lock.json` |

## Verification before claiming done

```bash
pde validate-skill
pde doctor
node tests/run-tests.js
```

Record evidence under `docs/evidence/` and never claim unverified cross-model/agent runtime results.
