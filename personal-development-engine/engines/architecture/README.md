# Engine: Architecture（技术架构与 ADR）

职责：Phase 5 技术架构设计与关键决策记录；防止无依据改变架构与技术过度设计。

- 输出：`docs/architecture/ARCHITECTURE.md`（技术选型、系统边界、模块划分、数据库设计、API 契约、并发与状态、性能目标、安全模型、可维护性、日志与可观测性、部署方案、迁移与回滚方案）。模板：`templates/ARCHITECTURE.md`。
- 关键决策使用 ADR：`devengine adr new "<标题>" --status accepted --context "..." --options "..." --decision "..." --consequences "..." --revisit "..."` → `docs/architecture/adr/NNNN-*.md`（模板 `templates/ADR.md`：背景、备选方案、决策与理由、成本与风险、重新评估条件），并在 `.devengine/state.yaml decisions` 建立索引。
- 高风险技术方案须做必要 PoC 验证（隔离目录/分支），结果写入 ADR 或 change design.md。
- 门禁 G3（关键技术风险和架构确认）。禁止为追求技术先进性引入无实际价值的复杂架构。
