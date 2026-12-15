# Engine: Development（Phase 6 Planning + Phase 7 Implementation）

- **Planning**：基于 OpenSpec change 的 `tasks.md`（唯一任务清单）与 `devengine scope`（版本/范围）。每个任务包含编号、目标、优先级、前置依赖、修改范围、关联需求、验收条件、测试要求、状态；端到端业务能力优先拆分；需求-任务-变更-测试可追溯。
- **Implementation**：逐任务：读取规范 → 检查上下文 → 编写必要测试 → 实现 → 运行测试 → 代码审查 → 修复 → 验收 → `devengine task <id> --status done`。
- 工程纪律：小步提交、明确范围、复用现有代码、保持接口契约、不无授权大规模重构、不混入无关优化、保留用户未提交改动、不伪造测试结果、不删测试/弱化断言/隐藏错误。
- 发现新想法 → `devengine scope add` / `scope change add`，不直接开发。
- 状态与交接：`.devengine/state.yaml`（in_progress/completed_tasks）+ `devengine resume`。
