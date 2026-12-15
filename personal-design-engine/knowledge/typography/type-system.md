# Typography System Guidelines

## Type scale

Use a compact, role-based scale rather than ad-hoc sizes. Example for product UI:

| Role | Size / line-height | Weight | Usage |
|---|---|---|---|
| Display | 28–32 / 1.25 | 600–700 | Marketing hero, empty-state title |
| Page title | 20–24 / 1.3 | 600 | Primary page heading (one per page) |
| Section title | 16 / 1.4 | 600 | Card/section headings |
| Body | 14 / 1.55 | 400 | Default product text (dense tools may use 13/1.5) |
| Label / caption | 12 / 1.35 | 500 | Field labels, metadata, table headers |
| Mono | 12.5–13 / 1.5 | 400 | IDs, code, paths, numeric columns |

Marketing surfaces may use a larger display scale; operability surfaces should stay restrained so task content is above the fold.

## Rules

- Minimum body text 12px (13px preferred for dense tools); avoid text < 11px (PDE flags `tiny-text`).
- Line length 50–75 characters for reading surfaces; cap with `max-width: 65ch`.
- Heading hierarchy must be semantic and sequential; don't skip levels.
- Use `font-variant-numeric: tabular-nums` for numeric tables, metrics, timers.
- Long words / URLs: `overflow-wrap: anywhere` where needed; truncation only for secondary metadata with title/tooltip, never for critical identifiers.
- CJK + Latin mixed content: choose system stack (PingFang SC / Microsoft YaHei / Noto Sans CJK) with Latin-first fallback; test line-height for CJK (1.5–1.7).
- Avoid defaulting every project to Inter/Roboto/Geist/Space Grotesk unless the brand specifies it (detector flags overused fonts). Prefer system UI stacks for tools and offline reliability; define one distinctive face for brand surfaces if needed with local/self-hosted fallback.
- Font loading: self-host or system stack; `font-display: swap`; ensure layout doesn't shift (size-adjust / fallback metrics).

## Design tokens

Define typography tokens in `DESIGN.md` frontmatter (`typography.<role>` with fontFamily, fontSize, fontWeight, lineHeight) and map components to semantic roles.

## Common defects

- Flat hierarchy (all sizes within 1.25×) → little scanability.
- Oversized headings in dense screens pushing content below fold.
- Inconsistent number of sizes (5+ ad-hoc sizes).
- Placeholder-looking low contrast tiny captions.
