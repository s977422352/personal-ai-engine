# OpenSpec Change 快速填写指南（Standard / Full）

OpenSpec 是唯一需求/变更规范后端。用 `devengine change new <change-id>` 创建后，按需填写以下产物（以 `devengine change instructions <id>` 输出的 schema 为准，不强制全部写满）：

## proposal.md
- Why：为什么做（关联问题/目标/版本）
- What Changes：改什么（范围）
- Out of Scope：**明确不做**（防止范围蔓延）
- Impact：影响的产品目标/UI/架构/数据/API/兼容性/安全（可引用 `devengine scope change add` 的影响分析）

## specs/<domain>/spec.md（delta spec）
```markdown
## ADDED Requirements

### Requirement: <需求名>
The system SHALL <可验证行为>.

#### Scenario: <场景>
- **WHEN** <动作>
- **THEN** <可观察结果>
```
（修改/删除已有行为用 `## MODIFIED Requirements` / `## REMOVED Requirements`，遵循 OpenSpec 格式。）

## design.md（仅在需要时；简单 change 可省略）
- 技术方案、数据/API 契约、权限/安全、并发/异常、回滚、关键 ADR 链接。
- UI/UX 相关：引用 PDE 设计规范 `DESIGN.md` 与 PDE 评审（Phase 4）。

## tasks.md
```markdown
## Tasks
- [ ] 1.1 <任务目标>（需求：R1；验收：...；测试：...）
- [ ] 1.2 ...
```
- 端到端业务能力优先拆分；每项明确验收与测试；完成后勾选并用 `devengine task <id> --status done` 同步项目状态。

## 完成时
- `devengine change validate` 通过；`devengine review --run-tests [--ui ...]` 通过；`openspec archive <id> --yes`（或 `devengine change archive <id>`）。
