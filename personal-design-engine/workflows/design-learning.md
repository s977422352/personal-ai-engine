# Workflow: Personal Taste Calibration & Learning

Use to build, refine and review the personal aesthetic preference library. Calibration is optional at first install; do it incrementally when the user shares screenshots, links, or A/B choices.

## Principles

- Persistent file-based store, not chat memory: `preferences/taste-profile.yaml` (source of truth) + generated `preferences/personal-taste.md`.
- Distinguish three statuses:
  - `confirmed` — user explicitly approved;
  - `inferred` — guessed from one choice/context, **never** a global rule;
  - `principle` — general usability/accessibility baseline, not personal taste.
- Never infer an absolute global rule from a single incidental choice.
- Every record stores: product type scope, description, positive examples, negative examples, status, source, created/updated timestamps, confidence.
- Personal preferences live in PDE_HOME and are not uploaded. Shared repos should ignore/exclude `preferences/` personal data when the repo itself is shared.

## Inputs the user can provide

- Liked real software screenshots → save under `preferences/approved-designs/<slug>/` with `notes.md`.
- Disliked screenshots → `preferences/rejected-designs/<slug>/`.
- Links to great sites/apps → record URL + what specifically is liked.
- Feedback on a proposed direction → record decision + reason in `preferences/decision-history/`.
- A/B choice → record both options; mark as `inferred` unless user says it's a general preference.
- Accepted project UI → link project path + screenshot, then ask whether the liked traits generalize.

## Interactive calibration session

1. Ask the user for 2–4 examples they like and 2–4 they dislike (real software, not moodboards only).
2. For each example ask **what specifically** they like/dislike (density? typography? chrome? density? motion? native feel?).
3. Compare against existing preferences; identify conflicts and product-type scoping.
4. Propose candidate preference records (category, scope, confidence); ask user to confirm before writing `--status confirmed`.
5. Write records:

```bash
pde learn add "偏好：数据密集型工具采用高信息密度，减少装饰性留白" \
  --category density --product-type dashboard --status confirmed --confidence high \
  --positive "Linear issue list, JetBrains IDE" --negative "Marketing-style card grid in admin" \
  --source "user screenshot review 2026-12-15"

pde learn list --json
pde learn confirm <id> --source "user explicit confirmation"
pde learn reject <id>
```

6. Re-generate `personal-taste.md` automatically (`pde learn` writes it).

## Preference dimensions (use as `--category`)

`style`, `density`, `layout-proportion`, `typography`, `radius`, `border`, `shadow`, `color`, `navigation`, `cards`, `motion`, `icons`, `desktop-native-feel`, `professional-tool-feel`, `brand-expression`, `interaction-efficiency`.

## Using preferences during design work

- `pde search "<keywords>" --json` returns applicable preferences filtered by product type.
- Confirmed preferences influence defaults; inferred ones are hints only.
- Priority: user current instruction > project DESIGN.md > confirmed preference > PDE defaults.
- If a project contradicts a confirmed preference, follow the project and optionally suggest updating the global profile.
- Never write project-specific rules into global taste.

## Storage layout

```
preferences/
├── personal-taste.md          # generated readable summary
├── taste-profile.yaml         # authoritative structured store
├── approved-designs/          # positive screenshot assets + notes
├── rejected-designs/          # negative screenshot assets + notes
└── decision-history/          # A/B and direction decisions
```
