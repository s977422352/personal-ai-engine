# Workflow: Persistent Memory & Cross-Model Handoff（持久化记忆 / 跨模型交接）

## 单一权威来源
| 数据 | 文件 | 维护方式 |
|---|---|---|
| 项目配置 | `.devengine/project.yaml` | `devengine init`/手工 |
| 项目状态（唯一） | `.devengine/state.yaml` | `devengine phase/task/gate/issue/scope/review` |
| 需求/变更/任务 | `openspec/specs/`、`openspec/changes/` | OpenSpec CLI（`devengine change`） |
| 交接快照 | `.devengine/handoff.yaml` + `AGENTS.md` 托管快照 | `devengine resume`（自动生成） |
| 架构决策 | `docs/architecture/adr/` + `state.decisions` 索引 | `devengine adr new` |
| 设计规范 | `DESIGN.md` / `docs/design/DESIGN.md` | PDE / `pde init` |

**禁止**在多个 markdown 文件里重复描述同一状态。

## 何时更新
- 每个阶段检查点/门禁决策后：`devengine phase <next> --next "..."`、`devengine gate ...`
- 任务开始/完成/阻塞：`devengine task <id> --status ...`
- 发现阻塞/风险/已知问题：`devengine issue ...`
- 每次审查/测试后：`devengine review` 自动写入 `last_review/last_test`
- 每次检查点后运行 `devengine resume` 刷新交接文件与 `AGENTS.md` 快照。

## 新模型/新会话/上下文压缩后如何恢复
1. 读取全局 `personal-development-engine` Skill（Tier 1 规则）。
2. 在项目根运行 `devengine resume --json`（不要先通读所有文档）。
3. 按返回结果读取：
   - Tier 2：`.devengine/project.yaml`、`.devengine/handoff.yaml`、`README.md`
   - Tier 3：`state.yaml` 中当前 phase / in_progress / next_action、`openspec/changes/<current_change>/tasks.md`
   - Tier 4：与本任务直接相关的代码、`docs/architecture/ARCHITECTURE.md`、`change/design.md`
   - Tier 5：仅在需要时阅读 ADR、`openspec/changes/archive/`、`docs/planning/BACKLOG.md` 历史
4. 检查 `resume.warnings`（状态过期、无 in_progress、审查过期、盲区）并修正。
5. 确认 `next_action` 后继续；若与用户新指令冲突，以用户当前指令为准并更新状态。

## 交接内容最低字段
项目目标、研发模式、当前版本范围、已确认需求、关键架构、重要决策、已完成/进行中/未完成任务、已知问题、风险与阻塞、最近真实测试/审查结果、下一步。均已在 `handoff.yaml` 输出。
