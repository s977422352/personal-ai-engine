# Engine: Specification（需求与变更规范）

职责：为需求、变更、任务与验收提供**单一权威规范后端**，避免多套规范冲突。

- **默认后端：OpenSpec v2.4.1（vendored，MIT）** — `openspec/specs/<domain>/spec.md` 为系统行为真相；`openspec/changes/<id>/` 为变更提案（proposal.md / specs delta / design.md / tasks.md）；CLI 提供 `new change`、`status`、`list`、`validate`、`instructions`（`--json` 稳定契约）、`archive`。OpenSpec 遥测已强制关闭。
- DevEngine 只做**薄适配**（`scripts/lib/openspec.js` + `devengine change ...`），不重新实现规范解析/校验/归档，也不在 `.devengine/` 保留第二份 spec/task 副本。
- **可选替代后端：Spec Kit v1.5.0（MIT）** — 需 Python 3.11+ + uv；适合偏重 constitution/plan/tasks 的 greenfield 项目。同一项目只能选一个后端（`project.yaml spec_backend`），不默认安装以避免两套规范并存。
- 范围控制：`devengine scope` 维护统一需求池（must/optional/next/explore/rejected）与变更请求影响分析（10 维度）。
- 模板：`templates/change-brief.md`。

Commands: `devengine change new <id>`, `devengine change status|validate|instructions|use|archive`, `devengine scope ...`.
