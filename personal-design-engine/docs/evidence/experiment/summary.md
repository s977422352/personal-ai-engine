# PDE 对照实验：普通 AI 生成界面 vs PDE 设计工作流产出界面

- 运行时间：2026-12-15T07:05:32.436Z
- 需求：Sprint task board: summary metrics (Open / In progress / Done), task table (ID, title, status, owner, points, updated), status filter, search, clear filters, new task action; 390/768/1440 viewports.
- 方法：Deterministic paired HTML fixtures with identical functional content and comparable size; reviewed by the same pde review command (Chromium headless, 3 viewports, axe-core 4.14.1, Impeccable 4.13.16, pixel diff).

## 指标对比

| 指标 | 普通 AI 生成（基线） | PDE 工作流产出 | 差异 |
|---|---:|---:|---:|
| Verdict | fail | needs_visual_review | fail → needs_visual_review |
| 总分（覆盖 60%） | 50（部分） | 100（部分） | +50 |
| 触发门禁 | critical-accessibility, horizontal-overflow | 无 | 消除 2 项 |
| critical / high / medium / low | 6 / 5 / 29 / 5 | 0 / 0 / 0 / 0 | — |
| axe 违规节点总数 | 43 | 0 | -43 |
| Impeccable 命中的反模式数 | 15 | 0 | -15 |
| 最大横向溢出（px） | 42 | 0 | -42 |
| 截图数量（390/768/1440） | 3 | 3 | — |
| 源文件字节数 | 4673 | 9210 | 4537 |
| 审查耗时（ms） | 3028 | 2232 | — |

## 分项得分（客观可自动检测维度）

| 维度 | 权重 | 基线 | PDE |
|---|---:|---:|---:|
| visual_consistency | 20 | 22 | 100 |
| information_hierarchy | 15 | 待视觉/人工补全 | 待视觉/人工补全 |
| space_and_layout | 15 | 78 | 100 |
| interaction_efficiency | 15 | 待视觉/人工补全 | 待视觉/人工补全 |
| typography | 10 | 60 | 100 |
| visual_craft | 10 | 待视觉/人工补全 | 待视觉/人工补全 |
| responsive_and_edge_states | 10 | 78 | 100 |
| accessibility | 5 | 0 | 100 |

## 命中规则

- 基线 axe 规则：color-contrast:serious, empty-table-header:minor, heading-order:moderate, label:critical, landmark-one-main:moderate, region:moderate, select-name:critical
- 基线 Impeccable 规则：side-tab, gradient-text, low-contrast, ai-color-palette, overused-font, skipped-heading, marketing-buzzword
- PDE axe 规则：无
- PDE Impeccable 规则：无

## 证据文件

- 基线报告：[`baseline/report.md`](baseline/report.md) · 截图：`baseline/mobile-390.png`, `baseline/tablet-768.png`, `baseline/desktop-1440.png`
- PDE 报告：[`pde/report.md`](pde/report.md) · 截图：`pde/mobile-390.png`, `pde/tablet-768.png`, `pde/desktop-1440.png`
- 机器可读汇总：[`summary.json`](summary.json)

## 说明与局限

- 两个页面为同一功能需求下的确定性实现，功能字段与操作一致（新建任务、状态筛选、搜索、清空筛选、任务表格）；基线模拟的是未加设计约束时常见的 AI 默认模板风格，PDE 版本遵循 `DESIGN.md` 令牌与 dashboard 模式。
- 本实验**没有调用 LLM**，因此 Token 消耗无法计量（记录为 N/A）；文件字节数与审查耗时仅作结构代理。真正意义上“同模型同预算”的 Token 对照需要在两个独立 Agent 会话中执行，见 `docs/limitations-roadmap.md`。
- 总分仅覆盖可自动检测的 60% 权重（信息层级/交互效率/视觉质感 3 项需视觉模型或用户基于截图确认）；PDE 版本仍有维度是 `待视觉/人工补全`。
- 对照结果验证了两点：PDE 审查工具链能真实区分两种 UI；按 PDE 规范产出的界面在客观检查上显著更优。它**不**构成“PDE 已通过所有审美标准”的证明。
