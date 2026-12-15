# Workflow: Standard Mode（普通功能 / 中等变更）

适用：新增普通功能、页面/接口、中等重构。使用 OpenSpec 作为规范后端（`devengine change ...`）。

## 步骤
1. **需求规范（G1）**：创建 change 并用 OpenSpec 产物描述需求：
   ```bash
   devengine change new add-export-csv --description "Export tasks to CSV"
   # 读取指引：devengine change instructions add-export-csv
   ```
   写入 `openspec/changes/add-export-csv/proposal.md`（Why / What / **Out of Scope**）与 `specs/<domain>/spec.md`（Requirement + Scenario）。明确 MVP 边界与不做的内容。
2. **技术方案**：`openspec/changes/<id>/design.md` 简要说明方案、数据/API 变化、风险；关键决策用 `devengine adr new`。
   - 如涉及 UI/UX：调用 **PDE**（`personal-design-engine` Skill）：按 PDE 选择 Quick/Standard，读取/更新项目 `DESIGN.md`，产出必要设计规范与验收标准（不在 DevEngine 复制设计知识）。
3. **任务拆分（G4）**：`openspec/changes/<id>/tasks.md` 勾选清单，每项含目标/验收/测试要求；端到端业务能力优先。
   `devengine gate G1 passed --evidence "proposal+spec"`；`devengine gate G4 passed --evidence "design+tasks"`。
4. **实现（Phase 7）**：逐任务：读规范→检查上下文→**先写必要测试**→实现→运行测试→自审→修复→`devengine task <id> --status done`。小步提交，保持契约。
5. **质量（G5）**：`devengine review --run-tests --ui <url|file>`（UI 时）。存在 critical/high 或测试失败不得宣布完成。独立审查不可用时如实标记。
6. **验收与归档**：`devengine change validate` 通过；需求/任务完成后 `openspec archive <id> --yes`（或 `devengine change archive <id>`）；更新 `devengine resume`；记录变更决策到 `.devengine/decisions/`。

## 升级与降级
- 范围扩大到多模块/新产品 → 与用户确认升级 Full。
- 实际是小修 → 可降为 Quick，不必强留空文档。
- 开发中出现新想法 → `devengine scope change add`，**未经用户批准不得进入当前 change**。
