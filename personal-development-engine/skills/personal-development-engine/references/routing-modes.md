# Routing Modes Reference

`devengine route "<request>"` → `explore | quick | standard | full | rescue | skip`（用户可 `--mode` 覆盖；简要说明理由）。

| Mode | Triggers | Pipeline | Gates | Notes |
|---|---|---|---|---|
| skip | 纯知识问答、技术咨询、简单示例（“什么是…”, “解释…”, “区别…”, “举个例子”） | 直接回答 | — | 不加载工作流、不建文档 |
| explore | “有个想法/可行性/值不值得/调研/PoC/先不写代码” | Phase 0 Idea → Phase 1 Discovery | G0 | 时间盒+退出条件；隔离 PoC；不自动立项开发 |
| quick | 小 bug、小功能、局部修改、文案样式微调 | 修改范围 → 实现 → 必要测试 → 状态 | G5（轻量） | 不写 PRD/架构；发现扩大则升级 |
| standard | 普通功能、接口、页面、中规模重构 | 需求规范(OpenSpec) → 技术方案 → 任务 → 实现(测试) → 审查 → 验收 | G1/G4/G5 | 中等深度；避免空文档 |
| full | 新产品、核心业务系统、大规模重构 | Phase 0–10 | G0–G7 | 用户确认仅限重大方向/范围/不可逆/生产/权限 |
| rescue | 接手无文档/混乱/停滞旧项目 | 逆向理解 → 恢复可运行基线 → 最小规范 → 债务评估 → 渐进改进 | G3/G4/G5 | 禁止默认推倒重来 |

## 校正规则
- 用户显式覆盖优先。
- Explore 通过 G0 且用户同意继续 → 转入 Standard/Full。
- Quick 影响多模块或架构 → 建议升级 Standard。
- UI/UX 任务：`delegate_design_to_pde = true`，由 PDE 决定自身 Quick/Standard/Full；DevEngine 模式只决定研发流程深度。
- 混合任务（如“新增订单 API 和订单管理页面”）：按 Standard 跑研发流程，其中 Design 阶段路由 PDE，后端与前端任务都关联同一 OpenSpec change。
- 简单知识问答 + 写代码示例：若明显只是提问 → skip；若要求落地到项目 → quick/standard。
