# PDE Anti-Patterns Quick List

These are **review rules, not absolute bans**. When a product scenario genuinely needs an element, it is allowed if there is a stated rationale recorded in the design spec or decision log.

| # | Anti-pattern | Why it hurts | Detection | Allowed when |
|---|---|---|---|---|
| 1 | Meaningless large rounded corners / every block a rounded card | Flattens hierarchy, template look | Multiple `border-radius >= 16px` containers, card-in-card | Product is playful/consumer and radius scale is intentional & consistent |
| 2 | Gradient overuse | Common AI template tell; harms text contrast | `linear-gradient` backgrounds, gradient text (`background-clip:text`) | Brand gradient used sparingly with verified contrast |
| 3 | Glassmorphism abuse | Readability & performance cost, dated look | `backdrop-filter: blur` on many panels | Overlays/modals over media where translucency aids context |
| 4 | Excessive shadows | Muddy depth, inconsistent elevation | Many distinct `box-shadow` values | Clear elevation scale (2–3 levels) documented |
| 5 | Decorative icons with no meaning | Noise, weakens scanability | Icon next to every heading, repeated decorative glyphs | Icons aid recognition or match a documented icon system |
| 6 | Lots of pill/capsule tags | Visual noise, instant AI/template signal | `border-radius: 999px` badges everywhere | Status chips in dense tables where space matters |
| 7 | Information density too low or too high | Wasted space or cognitive overload | Huge hero/whitespace inside data tools; cramped rows | Density matches product type (marketing vs dashboard) |
| 8 | Everything wrapped in cards | Visual fragmentation, borders everywhere | Card-like wrapper count high; nested cards | Cards represent distinct interactive items |
| 9 | Cards nested inside cards | Border/shadow stacking | `.card .card` patterns | Truly separate sub-objects; use dividers instead otherwise |
| 10 | Exaggerated headings & unreasonable whitespace | Pushes real content below fold | Oversized display type in operability screens | Marketing/landing hero only |
| 11 | Unclear primary/secondary button hierarchy | Users hesitate; wrong action clicked | Multiple solid primary buttons per group | Rare dual-primary workflows with labels |
| 12 | Inconsistent spacing/font-size/border | Feels unfinished | Off-scale values, one-off pixels | Explicit exceptions in DESIGN.md |
| 13 | Sacrificing interaction efficiency for looks | Slower workflows, hidden actions | Hover-only actions, excessive animation | Experiential/marketing surfaces |
| 14 | Sacrificing real business function for showcase | Broken flows, fake data UI | Disabled real controls, missing states | Never (prototype clearly labelled as prototype) |
| 15 | Ignoring long text, i18n and error states | Layout breaks in real use | No truncation/wrap rules, no empty/error/loading states | Never; must be handled |
| 16 | Obvious AI template look | Purple-on-dark, Inter everywhere, generic hero + 3 cards, emoji icons | Impeccable detector `slop` category + visual review | Brand guidelines explicitly require it |

## Exception protocol

If you deliberately keep a flagged pattern:
1. State the reason in `DESIGN.md` under "Design decisions / exceptions" or in `.pde/decisions/`.
2. Provide evidence (product context, not preference).
3. Re-run review and note the waiver so future agents don't "fix" it back.

See `knowledge/anti-patterns/ai-slop.md` for deeper governance and examples.
