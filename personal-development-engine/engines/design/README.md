# Engine: Design（UI/UX）— PDE adapter

本引擎不包含任何设计知识或审美数据，仅通过 `engines/design/adapter.yaml` 与 `scripts/lib/pde.js` 引用既有的 **Personal Design Engine（PDE，`~/personal-design-engine` / `$PDE_HOME`）**。

- Phase 4 Design 与所有 UI/UX 任务委托给 PDE：按 PDE Quick / Standard / Full 选择设计深度（研究 → 3 套方向 + 隔离原型 → DESIGN.md 冻结 → 实现 → 真实截图 + 视觉审查 → 修复 ≤3 轮 → 资产沉淀）。
- 项目级 `DESIGN.md` 是项目设计权威，优先于 PDE 全局审美偏好。
- DevEngine 将 PDE 评审结果（`pde review` verdict/score/coverage/gates）作为 G5 证据。
- 独立调用 PDE 不受 DevEngine 影响。
- PDE 不可用时：明确告知用户，按项目 `DESIGN.md` 与现有规范降级。
- 归属：设计知识、审美档案、设计工作流、设计模板全部在 PDE 仓库维护；DevEngine 只记录接口与调用。
