# DevEngine 实施记录（增量扩展）

日期：2026-12-15。基础：PDE v1.0.0（commit `006f9d9`, tag `v1.0.0`）保留不变；本记录为在其之上的 DevEngine 增量建设。

## 0. 起始检查点（PDE 现状）
- `~/personal-design-engine`：v1.0.0，`pde doctor` 全通过，14/14 验收通过，独立 Git 仓库干净。
- 资产：PDE Skill + 6 工作流 + 5 模板 + 7 知识领域 + 偏好档案（2 条 principle）+ 适配器 + vendored 工具链。
- 全局注册：Claude Code / Codex / Cursor / OpenCode 的 PDE Skill 链接与 `PDE:BEGIN/END` 托管区块；未安装客户端：Gemini CLI、GitHub Copilot；Codex CLI 运行态受原生依赖影响待验证。
- 未迁移、未改动任何 PDE 文件/链接/配置。

## 1. 上游调查与选型（Phase 0 增量）
- GitHub API + 浅克隆检查：Spec Kit (v1.5.0, Python/uv, MIT)、OpenSpec (2.4.1, Node≥22.20, MIT)、Superpowers (v7.1.0, MIT，含可选遥测，15 skills)、BMAD v7.2.1（LICENSE MIT，多角色/installer/uv）、GSD **已归档并迁移到 open-gsd/gsd-core**、ADR 模板仓库（mixed/CC-BY-NC-SA，不 vendor）、ruff 0.17.7 (MIT)、semgrep 1.189.0 (LGPL)、gitleaks 8.30.1 (MIT)、trivy 0.77.0 (Apache-2.0)。
- 结论：OpenSpec 作为默认规范后端；Spec Kit 作为文档化可选替代；Superpowers/BMAD 不安装仅吸收方法；GSD 不采用；安全工具可选不安装由 review 探测；PDE 通过适配器引用。
- 详见 `docs/methodology.md`、`docs/open-source-survey.md`、`config/dependency-lock.json`。

## 2. 仓库与工具链
- 创建 `~/personal-development-engine` 目录（建议结构 + `bin/` + `scripts/lib/` + `docs/evidence/`）。
- vendor `@fission-ai/openspec@2.4.1`（`--ignore-scripts`，22MB，66 包，`package-lock.json`）；在临时项目实测 `init --tools none --no-animation`、`new change --json`、`status --json`、`list --json`、`validate --json` 均正常；全局 `~/.config/openspec/config.json` 设 `telemetry.enabled=false`，adapter 强制 `OPENSPEC_TELEMETRY=0`。

## 3. 核心实现（第一优先级）
- `scripts/lib/{util,config,pde,openspec,scanner,router,scope,handoff,quality,adapters,knowledge,cli}.js` + `bin/devengine(.cmd)`。
- 实现：初始化（复用 OpenSpec，不覆盖已有，不复制知识库）、模式路由（explore/quick/standard/full/rescue/skip + 用户覆盖 + UI 委派 PDE）、范围控制（5 桶需求池、CR 10 维度影响分析、approve 才写入 in_scope、DoD）、阶段门禁 G0–G7、阶段/任务/问题记录、跨模型交接（state.yaml + handoff.yaml + AGENTS.md 快照 + `resume --json` 分层上下文与 warnings）、质量审查编排、ADR、经验库、适配器同步/卸载、更新/回滚。
- 实测中发现并修复：
  1. PDE `parse` 词表不含“登录页/按钮/颜色” → 路由 `detectUi` 改为 PDE 解析 ∪ 本地 UI 词表。
  2. 同名 `AGENTS.md` 备份歧义 → `backupFile` 改相对 HOME 路径编码。
  3. 增加 `devengine change use <id>` 与已存在 change 的提示。
  4. `blind_spots` 初始字符串造成警告误报 → 移除。
  5. `review --run-tests` 增加 `package.json scripts.test` 回退解析并记录 source。

## 4. 文档、工作流、策略、模板、引擎层
- Skill `skills/personal-development-engine/SKILL.md`（description 778/1024 字符）+ 4 份 references；9 个 workflows；4 个 policies；10 个 templates；7 个 engines 模块说明 + design adapter/README；7 个 adapter 定义 + 通用托管区块/项目片段。

## 5. 全局发现（复用 PDE 能力，不迁移 PDE）
- 执行 `devengine sync`：claude-code、codex、cursor、opencode 的 DevEngine Skill 符号链接与独立 `DEVENGINE:BEGIN/END` 区块写入；二次 sync 幂等（全部 unchanged）；`~/.local/bin/devengine` 符号链接创建。
- 验证：PDE `PDE:BEGIN/END` 区块逐字节未变；PDE skill 链接指向未变；用户原文前缀保留；`pde doctor` 仍通过；ZCode 系统技能列表已实际加载 `personal-development-engine`。

## 6. 验收测试（场景 A–J + 4 完整性测试）
- `tests/run-tests.js`：**14/14 通过**（19.1s）。详见 `docs/test-report.md` 与 `tests/evidence/test-results.json`。
- 覆盖 A–J 全部场景；以及 doctor/skill 校验/依赖锁/PDE 未复制、幂等同步/备份/卸载恢复/PDE 区块保护/copy 回退、更新回滚、知识沉淀边界与工程偏好与 PDE 审美分离。

## 7. 最终状态
- DevEngine v1.0.0 独立 Git 仓库（本地提交，不推送远端）。
- PDE v1.0.0 保持完整独立可用；PDE Git 工作区无改动。
