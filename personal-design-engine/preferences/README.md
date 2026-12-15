# Personal taste storage (PRIVATE)

Your real personal taste data is **not** stored in this public repository.

- Canonical (private) location: `${PDE_STATE_DIR:-~/.pde}/preferences/taste-profile.yaml`
  and generated `personal-taste.md`.
- Legacy copies inside this directory (`taste-profile.yaml`, `personal-taste.md`) are
  ignored by `.gitignore` and are auto-migrated to the private state dir on first read.
- `calibration/` contains neutral public comparison samples with no personal data.
- Use `pde learn add/list/confirm/reject` (writes to the private state dir).
- `pde learn list --json` returns `store_path` and `in_public_repo: false`.
