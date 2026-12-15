# Dashboard / Admin / Tool UI Patterns

## When to use
Internal tools, analytics dashboards, admin consoles, editors, IDE-like workspaces, monitoring panels.

## Default direction
- **Density**: medium-high. Row height 32–40px, control height 28–34px, body 13–14px. Efficient > airy.
- **Layout**: persistent left nav (200–240px, collapsible to icons) + top context bar + main scroll region. Optional right detail/inspector panel for split workflows. Avoid nested card grids; use flat surfaces with dividers and one clear content panel.
- **Hierarchy**: page title + primary action top-left/right; filters in a compact toolbar; content dominates. KPI strip: 3–5 metrics max with label above value, tabular numerals, subtle trend indicator (not giant hero numbers).
- **Color**: neutral surfaces (95% of area), one accent for primary action/selection, status colors only for semantics. Dark mode is a semantic remap with raised surfaces.
- **Components**: data table (sticky header, sort, filter, bulk actions, empty/loading/error states), filter bar, detail panel/drawer, command palette (`Ctrl/Cmd+K`) for power users, keyboard shortcuts.
- **Feedback**: skeletons for structure on first load, inline spinners for actions, toast for async results, URL reflects filters/tabs.

## Anti-patterns specific to dashboards
- Marketing-style hero spacing and oversized headings.
- Every KPI inside its own rounded gradient card.
- Hover-only row actions (keyboard inaccessible).
- Charts with low-contrast gridlines, no axis labels/units, color-only series.
- Decorative icons on every menu item without improving recognition.
- Card-in-card nesting inside side panels.
- Tables that overflow the page instead of scrolling in their container.

## Reference systems
JetBrains Ring UI (density, toolbar patterns), IBM Carbon (data tables, structured spacing), Linear-style keyboard-first navigation, Fluent UI (desktop), GitHub Primer (developer tools).

## Review checks (beyond global)
- Can an operator complete the primary task without a mouse?
- Are filter/search/pagination states reflected and restorable?
- Do empty/loading/error states exist for every data region?
- Is numeric data aligned & tabular?
- Density: how many useful rows visible at 1440×900?
