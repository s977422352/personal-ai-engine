# Workflow: Full Mode（全新产品 / 核心业务系统 / 大规模重构）

执行 Phase 0–10 完整生命周期与阶段门禁 G0–G7。用户确认只用于重大方向、范围变化、不可逆决策、生产环境、额外权限；普通工程决策按规范自主完成。

| 阶段 | 产出（按需，不造空模板） | 命令/工具 | 门禁 |
|---|---|---|---|
| 0 Idea | `docs/product/IDEA.md`：想法、用户、问题、价值假设、替代方案、投入、机会成本、止损条件 | `devengine route` / `templates/IDEA.md` | — |
| 1 Discovery | `docs/product/RESEARCH.md`：需求、竞品、可复用开源（许可证）、可行性、成本、法律/安全；隔离 PoC | `templates/RESEARCH.md`；`pde search` 可选 | **G0** |
| 2 Definition | 产品目标、画像、场景、功能/非功能需求、业务规则、权限模型、异常、MVP 边界、明确不做、验收标准、成功指标 | OpenSpec `openspec/specs/<domain>/spec.md` + `proposal.md`（单一需求权威，不另写 PRD 冲突副本；需要 PRD 叙述时放 `docs/product/PRD.md` 并引用 spec） | **G1** |
| 3 Business Flow | `docs/design/USER-FLOWS.md`：用户路径、Mermaid 流程图、状态机、页面关系、数据流、角色权限、异常恢复、核心操作生命周期 | `templates/USER-FLOWS.md`（Mermaid） | **G2** |
| 4 Design | 调用 **PDE**（`personal-design-engine` Skill）：Quick/Standard/Full 可选；3 套方向+隔离原型、`DESIGN.md`、tokens、交互规范、视觉验收标准 | `pde` CLI / PDE workflows；结果写入 `DESIGN.md` | G2 的一部分 |
| 5 Architecture | `docs/architecture/ARCHITECTURE.md`：选型、边界、模块、数据模型、API 契约、并发/状态、性能目标、安全模型、日志可观测、部署、迁移回滚；关键决策 `devengine adr new`；高风险 PoC | `templates/ARCHITECTURE.md`、`devengine adr` | **G3** |
| 6 Planning | OpenSpec `tasks.md`（每任务：编号、目标、优先级、前置、修改范围、关联需求、验收条件、测试要求、状态）；`docs/planning/ROADMAP.md` + `BACKLOG.md`（或 `devengine scope`）；需求-任务-变更-测试可追溯 | `devengine change new`、`devengine scope` | **G4** |
| 7 Implementation | 逐任务：读规范→上下文→先测试→实现→测试→代码审查→修复→验收→更新状态；小步提交；发现新想法进 Backlog | `devengine task`、`devengine phase` | — |
| 8 Quality | 功能/单元/集成/E2E/回归/边界/并发/性能/安全/依赖/密钥/UI 视觉/可靠性；实现者与审查者分离（独立上下文/模型），无法独立时标记 | `devengine review --run-tests --ui <url>`；可用 ruff/semgrep/gitleaks/trivy | **G5** |
| 9 Release | 发布清单、版本号、构建、安装包、CHANGELOG、配置/DB 迁移、发布验证、用户文档、回滚方案、监控日志；**未经明确授权不得自动发布生产** | `templates/RELEASE-CHECKLIST.md`、`devengine resume` | **G6** |
| 10 Feedback | 用户反馈、指标变化、未解决问题、技术债、错误复盘、有效/无效决策、无价值功能、下版本优先；沉淀经验 `devengine learn` | `templates/RETROSPECTIVE.md`、`devengine learn add` | **G7** |

## 并行与重叠
允许独立任务并行（如 UI 设计与技术 PoC 并行），不得为等待所有设计稿阻塞不相关技术研究。门禁不是僵化瀑布：小范围迭代可直接推进，但**阻塞项必须记录**（`devengine gate <G> blocked --note "..."`）。

## 范围变更
开发中任何新功能想法：
```bash
devengine scope change add "新需求" --desc "..."
# 查看影响分析（10 维度），用户明确批准后才进入当前版本：
devengine scope change approve CR-001 --bucket must
```
禁止因不断发现新方向无限延迟已定版本交付。每个版本用 `devengine scope version set` 定义 **Definition of Done**。

## 上下文与交接
每个阶段检查点：`devengine phase <next> --next "..."`、`devengine resume`（更新 `.devengine/handoff.yaml` 与 `AGENTS.md` 快照）。切换模型/新会话先 `devengine resume --json`。
