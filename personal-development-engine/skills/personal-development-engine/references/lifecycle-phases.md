# Lifecycle Phases (Phase 0–10) Quick Reference

| Phase | `devengine phase` | Outputs | Commands/Templates | Gate |
|---|---|---|---|---|
| 0 Idea | `idea` | 想法、目标用户、问题、价值假设、替代方案、投入、机会成本、止损条件、时间盒 | `templates/IDEA.md`; `devengine scope add --bucket explore` | — |
| 1 Discovery | `discovery` | 需求/市场/竞品/开源/商业价值/可行性/成本/法律安全；隔离 PoC；G0 建议 | `templates/RESEARCH.md`; `devengine gate G0` | G0 |
| 2 Definition | `definition` | 产品目标、画像、场景、功能/非功能、业务规则、权限、异常、MVP 边界、明确不做、验收标准、成功指标 | OpenSpec `change new` + `proposal.md`/`specs/`; `devengine scope version set` | G1 |
| 3 Business Flow | `business-flow` | 用户路径、Mermaid 流程图、状态机、页面关系、数据流、角色权限、异常恢复、核心操作生命周期 | `templates/USER-FLOWS.md` | G2 |
| 4 Design | `design` | PDE 工作流：IA/线框/高保真/原型/设计规范/视觉验收标准 | PDE skill / `pde` CLI; 项目 `DESIGN.md` | part of G2 |
| 5 Architecture | `architecture` | 选型、边界、模块、数据库、API、并发、性能、安全、可观测、部署、迁移回滚；ADR | `templates/ARCHITECTURE.md`; `devengine adr new` | G3 |
| 6 Planning | `planning` | 任务（编号/目标/优先级/依赖/范围/需求/验收/测试/状态）、路线图、backlog、可追溯 | OpenSpec `tasks.md`; `devengine scope`; `templates/ROADMAP.md` | G4 |
| 7 Implementation | `implementation` | 小步提交、测试、审查、修复、验收、任务状态 | `devengine task <id> --status done|in_progress|blocked` | — |
| 8 Quality | `quality` | 功能/单元/集成/E2E/回归/边界/并发/性能/安全/依赖/密钥/UI 视觉/可靠性 | `devengine review --run-tests [--ui ..]` | G5 |
| 9 Release | `release` | 发布清单、版本、构建、包、CHANGELOG、迁移、验证、文档、回滚、监控 | `templates/RELEASE-CHECKLIST.md` | G6 |
| 10 Feedback | `feedback` | 反馈、指标、未解决问题、债务、错误复盘、有效/无效决策、下版优先 | `templates/RETROSPECTIVE.md`; `devengine learn` | G7 |

Gates are **not waterfall-locked**: independent tasks may run in parallel; overlap allowed; blocked gates must be recorded with `devengine gate <G> blocked --note "..."`.
