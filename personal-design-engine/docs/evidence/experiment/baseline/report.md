# 设计质量审查报告 — experiment

- 运行 ID：`run-2026-12-15T07-05-30-188Z`
- 审查时间：2026-12-15T07:05:30.188Z
- 产品类型：unknown
- 目标：file://<PDE_HOME>/tests/fixtures/experiment/baseline/index.html
- 视觉采集方式：`playwright_core`
- 质量目标：85 / 100（建议目标，非设计认证）

## 结论：**fail**（50 / 100，部分评分，覆盖 60.0%）


> ⛔ 触发非补偿性门禁：critical-accessibility, horizontal-overflow（总分不能抵消）
> 总分是基于可验证证据的启发式建议值，不是客观设计认证；未覆盖的视觉主观项必须由具备视觉能力的模型或用户基于截图确认。

## 评分明细

| 维度 | 权重 | 客观分 | 最终分 | 需视觉审查 |
|---|---:|---:|---:|---|
| 视觉一致性 | 20 | 22 | 22 | 是 |
| 信息层级 | 15 | — | 待视觉/人工补全 | 是 |
| 空间与布局 | 15 | 78 | 78 | 是 |
| 交互效率 | 15 | — | 待视觉/人工补全 | 是 |
| 字体与排版 | 10 | 60 | 60 | 是 |
| 视觉质感 | 10 | — | 待视觉/人工补全 | 是 |
| 响应式及边界状态 | 10 | 78 | 78 | 是 |
| 可访问性 | 5 | 0 | 0 | 是 |

评分覆盖权重：60.0%；问题计数：critical 6 / high 5 / medium 29 / low 5

## 问题清单（按严重程度）

### [CRITICAL] axe: Form elements must have labels

- 类别：accessibility · 检查项：`axe-critical` · 来源：objective
- 说明：label @ mobile-390 (4 node(s))
- 证据：```json
{
  "rule": "label",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        "tr:nth-child(1) > td:nth-child(1) > input[type=\"checkbox\"]"
      ],
      "impact": "critical",
      "failureSummary": "Fix any of the following:\n  Element does not have an implicit (wrapped) <label>\n  Element does not have an explicit <label>\n  aria-label attribute does not exist or is empty\n  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty\n  Element has no title attribute\n  Element has no placeholder attribute\n  Element's default semantics were",
      "html": "<input type=\"checkbox\" style=\"\">"
    },
    {
      "target": [
        "tr:nth-child(2) > td:nth-child(1) > input[type=\"checkbox\"]"
      ],
      "
```

### [CRITICAL] axe: Select element must have an accessible name

- 类别：accessibility · 检查项：`axe-critical` · 来源：objective
- 说明：select-name @ mobile-390 (1 node(s))
- 证据：```json
{
  "rule": "select-name",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        "select"
      ],
      "impact": "critical",
      "failureSummary": "Fix any of the following:\n  Element does not have an implicit (wrapped) <label>\n  Element does not have an explicit <label>\n  aria-label attribute does not exist or is empty\n  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty\n  Element has no title attribute\n  Element's default semantics were not overridden with role=\"none\" or rol",
      "html": "<select><option>All statuses</option><option>Open</option><option>In progress</option><option>Done</option></select>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/select-name?appli
```

### [CRITICAL] axe: Form elements must have labels

- 类别：accessibility · 检查项：`axe-critical` · 来源：objective
- 说明：label @ tablet-768 (4 node(s))
- 证据：```json
{
  "rule": "label",
  "viewport": "tablet-768",
  "nodes": [
    {
      "target": [
        "tr:nth-child(1) > td:nth-child(1) > input[type=\"checkbox\"]"
      ],
      "impact": "critical",
      "failureSummary": "Fix any of the following:\n  Element does not have an implicit (wrapped) <label>\n  Element does not have an explicit <label>\n  aria-label attribute does not exist or is empty\n  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty\n  Element has no title attribute\n  Element has no placeholder attribute\n  Element's default semantics were",
      "html": "<input type=\"checkbox\" style=\"\">"
    },
    {
      "target": [
        "tr:nth-child(2) > td:nth-child(1) > input[type=\"checkbox\"]"
      ],
      "
```

### [CRITICAL] axe: Select element must have an accessible name

- 类别：accessibility · 检查项：`axe-critical` · 来源：objective
- 说明：select-name @ tablet-768 (1 node(s))
- 证据：```json
{
  "rule": "select-name",
  "viewport": "tablet-768",
  "nodes": [
    {
      "target": [
        "select"
      ],
      "impact": "critical",
      "failureSummary": "Fix any of the following:\n  Element does not have an implicit (wrapped) <label>\n  Element does not have an explicit <label>\n  aria-label attribute does not exist or is empty\n  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty\n  Element has no title attribute\n  Element's default semantics were not overridden with role=\"none\" or rol",
      "html": "<select><option>All statuses</option><option>Open</option><option>In progress</option><option>Done</option></select>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/select-name?appli
```

### [CRITICAL] axe: Form elements must have labels

- 类别：accessibility · 检查项：`axe-critical` · 来源：objective
- 说明：label @ desktop-1440 (4 node(s))
- 证据：```json
{
  "rule": "label",
  "viewport": "desktop-1440",
  "nodes": [
    {
      "target": [
        "tr:nth-child(1) > td:nth-child(1) > input[type=\"checkbox\"]"
      ],
      "impact": "critical",
      "failureSummary": "Fix any of the following:\n  Element does not have an implicit (wrapped) <label>\n  Element does not have an explicit <label>\n  aria-label attribute does not exist or is empty\n  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty\n  Element has no title attribute\n  Element has no placeholder attribute\n  Element's default semantics were",
      "html": "<input type=\"checkbox\" style=\"\">"
    },
    {
      "target": [
        "tr:nth-child(2) > td:nth-child(1) > input[type=\"checkbox\"]"
      ],
     
```

### [CRITICAL] axe: Select element must have an accessible name

- 类别：accessibility · 检查项：`axe-critical` · 来源：objective
- 说明：select-name @ desktop-1440 (1 node(s))
- 证据：```json
{
  "rule": "select-name",
  "viewport": "desktop-1440",
  "nodes": [
    {
      "target": [
        "select"
      ],
      "impact": "critical",
      "failureSummary": "Fix any of the following:\n  Element does not have an implicit (wrapped) <label>\n  Element does not have an explicit <label>\n  aria-label attribute does not exist or is empty\n  aria-labelledby attribute does not exist, references elements that do not exist or references elements that are empty\n  Element has no title attribute\n  Element's default semantics were not overridden with role=\"none\" or rol",
      "html": "<select><option>All statuses</option><option>Open</option><option>In progress</option><option>Done</option></select>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/select-name?app
```

### [HIGH] axe: Elements must meet minimum color contrast ratio thresholds

- 类别：accessibility · 检查项：`axe-serious` · 来源：objective
- 说明：color-contrast @ mobile-390 (1 node(s))
- 证据：```json
{
  "rule": "color-contrast",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        "th:nth-child(6)"
      ],
      "impact": "serious",
      "failureSummary": "Fix any of the following:\n  Element has insufficient color contrast of 2.53 (foreground color: #9ca3af, background color: #ffffff, font size: 9.0pt (12px), font weight: bold). Expected contrast ratio of 4.5:1",
      "html": "<th>Updated</th>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/color-contrast?application=axeAPI"
}
```

### [HIGH] 横向溢出 @ [object Object]

- 类别：layout · 检查项：`horizontal-overflow` · 来源：objective
- 说明：页面宽度 432px，超出视口 42px
- 证据：```json
[
  {
    "tag": "table",
    "cls": "",
    "left": 48,
    "right": 432,
    "width": 384
  },
  {
    "tag": "thead",
    "cls": "",
    "left": 48,
    "right": 432,
    "width": 384
  },
  {
    "tag": "tr",
    "cls": "",
    "left": 48,
    "right": 432,
    "width": 384
  },
  {
    "tag": "th",
    "cls": "",
    "left": 368,
    "right": 432,
    "width": 64
  },
  {
    "tag": "tbody",
    "cls": "",
    "left": 48,
    "right": 432,
    "width": 384
  },
  {
    "tag": "tr",
    "cls": "",
    "left": 48,
    "right": 432,
    "width": 384
  },
  {
    "tag": "td",
    "cls": "",
    "left": 368,
    "right": 432,
    "width": 64
  },
  {
    "tag": "tr",
    "cls": "",
    "left": 48,
    "right": 432,
    "width": 384
  }
]
```

### [HIGH] 表单控件缺少标签 @ [object Object]

- 类别：accessibility · 检查项：`inputs-without-label` · 来源：objective
- 说明：6 个输入控件没有关联 label/aria-label

### [HIGH] 表单控件缺少标签 @ [object Object]

- 类别：accessibility · 检查项：`inputs-without-label` · 来源：objective
- 说明：6 个输入控件没有关联 label/aria-label

### [HIGH] 表单控件缺少标签 @ [object Object]

- 类别：accessibility · 检查项：`inputs-without-label` · 来源：objective
- 说明：6 个输入控件没有关联 label/aria-label

### [MEDIUM] axe: Heading levels should only increase by one

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：heading-order @ mobile-390 (1 node(s))
- 证据：```json
{
  "rule": "heading-order",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        ".stat:nth-child(1) > h3"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Heading order invalid",
      "html": "<h3>Open Tasks</h3>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/heading-order?application=axeAPI"
}
```

### [MEDIUM] axe: Document should have one main landmark

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：landmark-one-main @ mobile-390 (1 node(s))
- 证据：```json
{
  "rule": "landmark-one-main",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        "html"
      ],
      "impact": "moderate",
      "failureSummary": "Fix all of the following:\n  Document does not have a main landmark",
      "html": "<html lang=\"en\">"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/landmark-one-main?application=axeAPI"
}
```

### [MEDIUM] axe: All page content should be contained by landmarks

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：region @ mobile-390 (6 node(s))
- 证据：```json
{
  "rule": "region",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        ".stats"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<section class=\"stats\">"
    },
    {
      "target": [
        "h2"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<h2>Tasks</h2>"
    },
    {
      "target": [
        "select"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<select><option>All statuses</option><option>Open</option><option>In progress</option><option
```

### [MEDIUM] axe: Heading levels should only increase by one

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：heading-order @ tablet-768 (1 node(s))
- 证据：```json
{
  "rule": "heading-order",
  "viewport": "tablet-768",
  "nodes": [
    {
      "target": [
        ".stat:nth-child(1) > h3"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Heading order invalid",
      "html": "<h3>Open Tasks</h3>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/heading-order?application=axeAPI"
}
```

### [MEDIUM] axe: Document should have one main landmark

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：landmark-one-main @ tablet-768 (1 node(s))
- 证据：```json
{
  "rule": "landmark-one-main",
  "viewport": "tablet-768",
  "nodes": [
    {
      "target": [
        "html"
      ],
      "impact": "moderate",
      "failureSummary": "Fix all of the following:\n  Document does not have a main landmark",
      "html": "<html lang=\"en\">"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/landmark-one-main?application=axeAPI"
}
```

### [MEDIUM] axe: All page content should be contained by landmarks

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：region @ tablet-768 (6 node(s))
- 证据：```json
{
  "rule": "region",
  "viewport": "tablet-768",
  "nodes": [
    {
      "target": [
        ".stats"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<section class=\"stats\">"
    },
    {
      "target": [
        "h2"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<h2>Tasks</h2>"
    },
    {
      "target": [
        "select"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<select><option>All statuses</option><option>Open</option><option>In progress</option><option
```

### [MEDIUM] axe: Heading levels should only increase by one

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：heading-order @ desktop-1440 (1 node(s))
- 证据：```json
{
  "rule": "heading-order",
  "viewport": "desktop-1440",
  "nodes": [
    {
      "target": [
        ".stat:nth-child(1) > h3"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Heading order invalid",
      "html": "<h3>Open Tasks</h3>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/heading-order?application=axeAPI"
}
```

### [MEDIUM] axe: Document should have one main landmark

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：landmark-one-main @ desktop-1440 (1 node(s))
- 证据：```json
{
  "rule": "landmark-one-main",
  "viewport": "desktop-1440",
  "nodes": [
    {
      "target": [
        "html"
      ],
      "impact": "moderate",
      "failureSummary": "Fix all of the following:\n  Document does not have a main landmark",
      "html": "<html lang=\"en\">"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/landmark-one-main?application=axeAPI"
}
```

### [MEDIUM] axe: All page content should be contained by landmarks

- 类别：accessibility · 检查项：`axe-moderate` · 来源：objective
- 说明：region @ desktop-1440 (6 node(s))
- 证据：```json
{
  "rule": "region",
  "viewport": "desktop-1440",
  "nodes": [
    {
      "target": [
        ".stats"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<section class=\"stats\">"
    },
    {
      "target": [
        "h2"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<h2>Tasks</h2>"
    },
    {
      "target": [
        "select"
      ],
      "impact": "moderate",
      "failureSummary": "Fix any of the following:\n  Some page content is not contained by landmarks",
      "html": "<select><option>All statuses</option><option>Open</option><option>In progress</option><opti
```

### [MEDIUM] 标题层级跳跃 @ [object Object]

- 类别：accessibility · 检查项：`heading-skip` · 来源：objective
- 说明：存在 hN → hN+2 及以上的跳级

### [MEDIUM] 标题层级跳跃 @ [object Object]

- 类别：accessibility · 检查项：`heading-skip` · 来源：objective
- 说明：存在 hN → hN+2 及以上的跳级

### [MEDIUM] 标题层级跳跃 @ [object Object]

- 类别：accessibility · 检查项：`heading-skip` · 来源：objective
- 说明：存在 hN → hN+2 及以上的跳级

### [MEDIUM] Side-tab accent border

- 类别：ai-antipattern · 检查项：`side-tab` · 来源：objective
- 说明：A bar down one side of a rounded box. Use a full border, a background tint, or a leading icon or label instead.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 43,
  "snippet": "border-left: 6px + border-radius: 24px"
}
```

### [MEDIUM] Side-tab accent border

- 类别：ai-antipattern · 检查项：`side-tab` · 来源：objective
- 说明：A bar down one side of a rounded box. Use a full border, a background tint, or a leading icon or label instead.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 44,
  "snippet": "border-left: 6px + border-radius: 24px"
}
```

### [MEDIUM] Side-tab accent border

- 类别：ai-antipattern · 检查项：`side-tab` · 来源：objective
- 说明：A bar down one side of a rounded box. Use a full border, a background tint, or a leading icon or label instead.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 45,
  "snippet": "border-left: 6px + border-radius: 24px"
}
```

### [MEDIUM] Gradient text

- 类别：ai-antipattern · 检查项：`gradient-text` · 来源：objective
- 说明：Gradient text is decorative rather than meaningful — a common AI tell, especially on headings and metrics. Use solid colors for text.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 37,
  "snippet": "background-clip: text + gradient"
}
```

### [MEDIUM] Low contrast text

- 类别：ai-antipattern · 检查项：`low-contrast` · 来源：objective
- 说明：Text does not meet WCAG AA contrast requirements (4.5:1 for body, 3:1 for large text). Increase the contrast between text and background.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 38,
  "snippet": "3.0:1 (need 4.5:1) — text #e0e7ff on #667eea (gradient on body)"
}
```

### [MEDIUM] Low contrast text

- 类别：ai-antipattern · 检查项：`low-contrast` · 来源：objective
- 说明：Text does not meet WCAG AA contrast requirements (4.5:1 for body, 3:1 for large text). Increase the contrast between text and background.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 43,
  "snippet": "3.9:1 (need 4.5:1) — text #6b7280 on #eae4f1 (gradient on body) (and 2 more)"
}
```

### [MEDIUM] AI color palette

- 类别：ai-antipattern · 检查项：`ai-color-palette` · 来源：objective
- 说明：Purple/violet gradients and cyan-on-dark are the most recognizable tells of AI-generated UIs. A gradient in one of those hues is the tell on its own; flat neon ink on a dark ground is charged once a second tell hue joins it. Choose a distinctive, intentional palette.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 43,
  "snippet": "Purple/violet text (#4c1d95) on heading"
}
```

### [MEDIUM] AI color palette

- 类别：ai-antipattern · 检查项：`ai-color-palette` · 来源：objective
- 说明：Purple/violet gradients and cyan-on-dark are the most recognizable tells of AI-generated UIs. A gradient in one of those hues is the tell on its own; flat neon ink on a dark ground is charged once a second tell hue joins it. Choose a distinctive, intentional palette.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 44,
  "snippet": "Purple/violet text (#4c1d95) on heading"
}
```

### [MEDIUM] AI color palette

- 类别：ai-antipattern · 检查项：`ai-color-palette` · 来源：objective
- 说明：Purple/violet gradients and cyan-on-dark are the most recognizable tells of AI-generated UIs. A gradient in one of those hues is the tell on its own; flat neon ink on a dark ground is charged once a second tell hue joins it. Choose a distinctive, intentional palette.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 45,
  "snippet": "Purple/violet text (#4c1d95) on heading"
}
```

### [MEDIUM] Low contrast text

- 类别：ai-antipattern · 检查项：`low-contrast` · 来源：objective
- 说明：Text does not meet WCAG AA contrast requirements (4.5:1 for body, 3:1 for large text). Increase the contrast between text and background.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 55,
  "snippet": "2.2:1 (need 4.5:1) — text #9ca3af on #f1edf6 (gradient on body) (and 9 more)"
}
```

### [MEDIUM] Overused font

- 类别：ai-antipattern · 检查项：`overused-font` · 来源：objective
- 说明：Inter, Roboto, Fraunces, Geist, Plus Jakarta Sans, and Space Grotesk are used on so many sites they no longer feel distinctive. Each new wave of AI-generated UIs converges on the same handful of faces. Choose a face that gives your interface personality.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 0,
  "snippet": "Primary font: inter"
}
```

### [MEDIUM] Skipped heading level

- 类别：ai-antipattern · 检查项：`skipped-heading` · 来源：objective
- 说明：Heading levels should not skip (e.g. h1 then h3 with no h2). Screen readers use heading hierarchy for navigation. Skipping levels breaks the document outline.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 0,
  "snippet": "<h1> \"Sprint 24 Dashboard\" followed by <h3> \"Open Tasks\" (missing h2)"
}
```

### [MEDIUM] AI color palette

- 类别：ai-antipattern · 检查项：`ai-color-palette` · 来源：objective
- 说明：Purple/violet gradients and cyan-on-dark are the most recognizable tells of AI-generated UIs. A gradient in one of those hues is the tell on its own; flat neon ink on a dark ground is charged once a second tell hue joins it. Choose a distinctive, intentional palette.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 0,
  "snippet": "Purple/violet accent colors detected"
}
```

### [MEDIUM] Gradient text

- 类别：ai-antipattern · 检查项：`gradient-text` · 来源：objective
- 说明：Gradient text is decorative rather than meaningful — a common AI tell, especially on headings and metrics. Use solid colors for text.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 0,
  "snippet": "background-clip: text + gradient"
}
```

### [MEDIUM] Marketing buzzword

- 类别：ai-antipattern · 检查项：`marketing-buzzword` · 来源：objective
- 说明：Generic SaaS phrases (streamline / empower / supercharge / world-class / enterprise-grade / next-generation / cutting-edge / etc) are instant AI tells. Pick a specific verb and noun that says what the product literally does.
- 证据：```json
{
  "file": "<PDE_HOME>/tests/fixtures/experiment/baseline/index.html",
  "line": 0,
  "snippet": "1 buzzword phrase: \"AI-powered next-generation task manage\""
}
```

### [MEDIUM] Purple/violet gradient detected

- 类别：static · 检查项：`purple-gradient` · 来源：objective

### [MEDIUM] backdrop-filter blur (glassmorphism) used; verify it serves a purpose

- 类别：static · 检查项：`glassmorphism` · 来源：objective

### [LOW] axe: Table header text should not be empty

- 类别：accessibility · 检查项：`axe-minor` · 来源：objective
- 说明：empty-table-header @ mobile-390 (1 node(s))
- 证据：```json
{
  "rule": "empty-table-header",
  "viewport": "mobile-390",
  "nodes": [
    {
      "target": [
        "th:nth-child(1)"
      ],
      "impact": "minor",
      "failureSummary": "Fix any of the following:\n  Element does not have text that is visible to screen readers\n  Element's default semantics were not overridden with role=\"none\" or role=\"presentation\"",
      "html": "<th></th>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/empty-table-header?application=axeAPI"
}
```

### [LOW] axe: Table header text should not be empty

- 类别：accessibility · 检查项：`axe-minor` · 来源：objective
- 说明：empty-table-header @ tablet-768 (1 node(s))
- 证据：```json
{
  "rule": "empty-table-header",
  "viewport": "tablet-768",
  "nodes": [
    {
      "target": [
        "th:nth-child(1)"
      ],
      "impact": "minor",
      "failureSummary": "Fix any of the following:\n  Element does not have text that is visible to screen readers\n  Element's default semantics were not overridden with role=\"none\" or role=\"presentation\"",
      "html": "<th></th>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/empty-table-header?application=axeAPI"
}
```

### [LOW] axe: Table header text should not be empty

- 类别：accessibility · 检查项：`axe-minor` · 来源：objective
- 说明：empty-table-header @ desktop-1440 (1 node(s))
- 证据：```json
{
  "rule": "empty-table-header",
  "viewport": "desktop-1440",
  "nodes": [
    {
      "target": [
        "th:nth-child(1)"
      ],
      "impact": "minor",
      "failureSummary": "Fix any of the following:\n  Element does not have text that is visible to screen readers\n  Element's default semantics were not overridden with role=\"none\" or role=\"presentation\"",
      "html": "<th></th>"
    }
  ],
  "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/empty-table-header?application=axeAPI"
}
```

### [LOW] Pill radius (999px) used; check overuse of capsule shapes

- 类别：static · 检查项：`pill-radius` · 来源：objective

### [LOW] Emoji characters present; ensure they are not used as UI icons

- 类别：static · 检查项：`emoji-as-icon` · 来源：objective

## 截图证据

- [mobile-390](<PDE_HOME>/docs/evidence/experiment/baseline/mobile-390.png) (390x844, 223792 bytes)
- [tablet-768](<PDE_HOME>/docs/evidence/experiment/baseline/tablet-768.png) (768x1024, 220191 bytes)
- [desktop-1440](<PDE_HOME>/docs/evidence/experiment/baseline/desktop.png) (1440x900, 357177 bytes)

## 可访问性（axe-core）摘要

- **serious** · color-contrast — Elements must meet minimum color contrast ratio thresholds（1 个节点）
- **minor** · empty-table-header — Table header text should not be empty（3 个节点）
- **moderate** · heading-order — Heading levels should only increase by one（3 个节点）
- **critical** · label — Form elements must have labels（12 个节点）
- **moderate** · landmark-one-main — Document should have one main landmark（3 个节点）
- **moderate** · region — All page content should be contained by landmarks（18 个节点）
- **critical** · select-name — Select element must have an accessible name（3 个节点）

## 修复轮次

- [ ] 第 1 轮：修复 critical/high → 重新截图 → 重新验收
- [ ] 第 2 轮（如需要）
- [ ] 第 3 轮（默认上限）
