# 实施记录（Phase 0 – Phase 6）

日期：2026-12-15。环境：macOS 27.3 arm64，用户 `<user>`，主工作目录 `<workspace>`。

## Phase 0：环境扫描与上游调查

**本机扫描结果**
- Node v22.20.0、npm 11.6.2、pnpm 10.34.9、Python 3.13.2（PyYAML 6.0.4）、git 2.50.1、curl、jq。
- Agent：Claude Code 2.1.220（`/usr/local/bin/claude`）、Codex npm 0.145.0（`/usr/local/lib/node_modules/@openai/codex`，但缺原生可选依赖运行报错）、ZCode 4.2.0（当前会话）、OpenCode 桌面/配置存在、Cursor 配置目录存在；无 Gemini CLI、无 GitHub Copilot。
- 已有全局配置：`~/.codex/AGENTS.md`（9 行中文约定）、`~/.codex/config.toml`（已有多个 MCP：medusa/stitch/node_repl/computer-use）、`~/.claude/settings.json`（env/model）、`~/.agents/skills/`（14 个既有技能，含旧版 `ui-ux-pro-max`）、`~/.cursor/`。
- 浏览器：Google Chrome 159.0.8154.59、Safari；Playwright 缓存有 chromium-1228/1255。
- 已有 `~/.npm/_npx/.../playwright` 1.65.2（缓存）；无全局 playwright。
- 未发现已有 `~/personal-design-engine` 或 `~/.pde`。

**上游调查**（GitHub API + 浅克隆 + 官方文档；详情 `docs/open-source-survey.md`）
- 确认版本/Commit/许可证：impeccable 4.13.16、ui-ux-pro-max v2.15.0、awesome-design-md 134 包、design.md 0.5.0、playwright-mcp 0.0.87、agentskills spec、playwright-core 1.66.0、axe-core 4.14.1。
- 发现 `penpot/penpot-mcp` 已 archived；`attentiondotnet/open-design` 415MB 且有云服务；`vercel-labs/agent-skills` 无根 LICENSE；本机旧 `ui-ux-pro-max` 为 67 风格版本（上游 80/194）。
- 官方文档确认：Claude Code `~/.claude/skills/`（支持符号链接）；Codex `$HOME/.agents/skills` + `~/.codex/AGENTS.md`；OpenCode `~/.agents/skills` 兼容；Gemini `~/.gemini/skills` + `~/.agents/skills` 别名；Copilot `~/.copilot/skills` + `~/.agents/skills`；Cursor 无标准全局 AGENTS（User Rules 在设置中）。

## Phase 1：最小可用核心 + 全局 Skill + 发现机制

- 初始化 `~/personal-design-engine` 目录结构（按需求建议结构，新增 `bin/`、`scripts/lib/`、`docs/evidence/`）。
- 编写 `bin/pde`（sh）、`bin/pde.cmd`（Windows）、`scripts/lib/{util,config,skill,adapters,cli}.js`。
- 编写 `skills/personal-design-engine/SKILL.md`（762 字符 description，覆盖中英文触发场景，非 UI skip，渐进加载 4 层）。
- 编写 `adapters/{claude-code,codex,gemini,cursor,opencode,copilot,generic}/adapter.yaml` 与受托管区块模板。
- 实测问题与修复：
  1. `adapter.yaml` 内 `${HOME}` 在流式/带空格路径下 YAML 解析失败 → 改为引号字符串并修复 `expandHome` 支持 `${PDE_HOME}`。
  2. 运行 `pde sync`：检测到 claude-code / codex / cursor / opencode，创建符号链接（`~/.agents/skills` 由 codex/opencode 共享）与托管区块；二次 `sync` 全部 `unchanged`（幂等）；备份 `~/.codex/AGENTS.md` 原文到 `~/.pde/backups/instructions/`。
  3. ZCode 会话中 Skill 列表已实际出现 `personal-design-engine`（来自 `~/.agents/skills/personal-design-engine/SKILL.md`）→ 全局发现实证。
- 创建 `~/.local/bin/pde` 符号链接；`pde --version` → 1.0.0。

## Phase 2：知识库、Impeccable、DESIGN.md 规范

- vendor UI UX Pro Max v2.15.0 脚本+数据到 `vendor/ui-ux-pro-max`（MIT）；实测 `--design-system`、`--domain ux` 检索正常。
- vendor 134 份 `awesome-design-md` 到 `vendor/awesome-design-md`；`pde search` 关键词打分检索正常。
- vendor npm 工具链（精确版本 + `--ignore-scripts`）：`impeccable@4.13.16`（检测器实测命中 gradient-text/side-tab/ai-color-palette 等）、`@google/design.md@0.5.0`（lint 实测输出 findings/summary）。
- 编写 `knowledge/`（7 个领域 11 个文件）、`workflows/`（6 个）、`templates/`（5 个）、`skills/.../references/`（6 个）。
- `config/defaults.yaml`（权重/门禁/视口/降级链/隐私）、`config/dependency-lock.json`、`VERSION`、`CHANGELOG.md`、`LICENSE`、`README.md`、`AGENTS.md`。

## Phase 3：Playwright 真实截图与自动化审查

- 实现 `scripts/lib/visual.js`（playwright-core 启动本地 Chrome、3 视口全页截图、DOM 指标、axe-core 注入、console/page errors、静态降级、pixelmatch 基线 diff）与 `scripts/lib/review.js`（Impeccable detect、DESIGN.md lint、100 分制评分、非补偿门禁、证据校验、Markdown 报告）。
- 实测问题与修复（均以真实运行发现）：
  1. `browser.version().catch` 误用（同步字符串）导致 `pde review` 挂起且 Chrome 进程泄漏 → 改为 `await browser.version()` 并确保 `try/finally` 关闭；复测单次审查 ~6s。
  2. 首版评分读取 `f.check` 而报告字段是 `f.id`，导致恶劣页面 100 分 → 重写 `scoreFromFindings`：按 id 去重取最高严重度、严重度扣分、主观维度无证据保持 `null`。
  3. 正常页面显示 `pass · 100/100` 误导（仅覆盖 60% 权重）→ 新增 verdict `needs_visual_review`，`partial_score` 标记与报告说明。
  4. 本地 HTTP 404 错误页被当成页面打分 98 → 增加 `http_status` 记录与非 2xx 的 high 发现 `http-error-status`；过滤 favicon 404 噪音。
- 实测结果：
  - 恶劣 fixture：`fail / 46 分`，门禁 `critical-accessibility + horizontal-overflow`，3 张截图（390/768/1440，实际 PNG 校验宽高），axe 16 条（含 3 critical button-name / 3 image-alt 等），Impeccable 多类反模式。
  - 良好 dashboard fixture：`needs_visual_review / 100 分（覆盖 60%）`，0 gates，0 axe，0 Impeccable，3 张截图。
  - 带视觉发现测试：无截图证据的发现被拒绝；`weak-hierarchy`（带截图路径）使信息层级 78，verdict `needs_work`。
  - HTTP 真实服务审查通过（修复 favicon 噪音后）。

## Phase 4：个人审美偏好与资产沉淀

- 实现 `taste-profile.yaml` 权威存储 + 自动生成 `personal-taste.md` + `pde learn add/list/confirm/reject/show`。
- 状态 `confirmed / inferred / principle`、产品类型作用域、正反示例、来源、时间、置信度；`inferred` 默认 low 且不当作全局规则。
- 实测：测试项 13 验证持久化、生命周期、dashboard 偏好不会泄漏到 marketing 查询。
- 当前全局档案：2 条 `principle`（通用设计原则），无 `confirmed` 个人偏好（等待用户校准）。
- 证据实验产出：`docs/evidence/experiment/`（baseline/pde 报告+截图，summary.json/md）。查看截图确认视觉差异真实：基线为紫蓝渐变+玻璃卡片+emoji；PDE 版为中性任务看板。

## Phase 5：跨 Agent 适配、更新/回滚与验收测试

- 编写 `tests/run-tests.js`（16 个测试覆盖 12 项验收 + 偏好/检索/基线/隐私），修复：`u.unlinkSync` 未导出 → `u.removePath`；截图 diff 中 `ensureDir` 未加 `u.`；测试隔离 HOME 和偏好存储；路径 `/private/tmp` vs `/tmp` realpath。
- 最终结果：**14/14 通过，~30s**（详见 `docs/test-report.md` 与 `tests/evidence/test-results.json`）。
- 更新/回滚测试：备份→`1.0.1-test`→doctor 冒烟→rollback→`1.0.0`→doctor 通过。
- 卸载/幂等/配置保护测试：两次 sync 幂等、原文备份精确一致、settings.json 未改动、uninstall 还原原文与清理链接、Windows copy 回退可用。

## Phase 6：重型工具评估

- 结论：Open Design、Penpot、penpot-mcp（已归档）、OpenPencil、Replica 均不纳入 MVP（理由见调查报告）；Storybook / Vercel agent-skills 为可选或按项目采用；Playwright MCP 保留可选安装命令但不作为依赖。

## 最终文档与验收

- 已创建：`docs/open-source-survey.md`、`docs/architecture.md`、`docs/installation.md`、`docs/usage-prompts.md`、`docs/taste-calibration.md`、`docs/project-integration.md`、`docs/operations.md`、`docs/limitations-roadmap.md`、`docs/test-report.md`、`docs/implementation-log.md`、`docs/evidence/agent-discovery.md`。
- Git 仓库初始化与提交（本地，不推送远端）。
