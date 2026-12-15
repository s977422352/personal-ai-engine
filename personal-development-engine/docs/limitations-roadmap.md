# 已知限制与后续路线

## 已知限制（v1.0.0，2026-12-15）

### 1. 客户端运行态验证
- **已实测发现**：ZCode 本会话系统技能列表实际加载了 `personal-development-engine`（来自 `~/.agents/skills/personal-development-engine/SKILL.md`）。
- **文件级已验证、会话内 E2E 未测**：Claude Code / Cursor / OpenCode 的 Skill 符号链接与 `DEVENGINE` 托管区块已写入并逐字节验证 PDE 区块未被改，但未在各自会话里做真实对话式触发测试。
- **Codex**：npm 包缺原生可选依赖（`@openai/codex-darwin-arm64`），`codex --help` 报错，无法做运行态实测；适配器路径按官方文档注册，标注**待验证**。
- **Gemini CLI / GitHub Copilot**：本机未安装客户端，仅生成适配器定义，未验证。
- Cursor/Copilot 没有统一全局指令文件，需在设置中粘贴 `adapters/generic/global-instructions.block.md`（脚本不会擅自改 GUI 设置）。

### 2. OpenSpec 集成深度
- 使用 vendored CLI（`devengine change ...`）进行 `new/status/list/validate/instructions/archive`；**未安装** OpenSpec 的项目级 AI skills/commands（`openspec init --tools none`），避免与 DevEngine Skill 争抢自动触发。用户若想要项目内 `/openspec-*` 斜杠技能可自行运行 `openspec update` 选择工具，DevEngine 不阻止但不再重复维护其规则。
- OpenSpec `instructions` 当前通过 CLI 输出；`validate --all` 的 `--json` 结构与 CLI 版本绑定（已锁 2.4.1），升级需回归测试。
- Spec Kit 仅作为文档化替代方案，未实现自动从 OpenSpec 迁移/双向同步（有意：同一项目只能有一个权威规范后端）。

### 3. 质量控制工具
- 本机未安装 ruff / semgrep / gitleaks / trivy（无 brew/pipx 环境）；`devengine review` 将其报告为 `missing_checks`（gap），不会当作通过。内置密钥正则扫描只是兜底，不能替代专业工具。
- `semgrep --config auto` 与 `trivy` 在安装后运行时需要网络更新规则/漏洞库（已标注 `network_required`）；离线时可能返回错误。
- 测试命令来自 `.devengine/project.yaml test_command`、`--test-command` 或 `package.json scripts.test`；不会自动猜测其他框架命令（如 pytest 需配置）。
- 独立审查依赖用户/Agent 在独立上下文执行并用 `--independent` 声明；CLI 本身不能强制隔离上下文。

### 4. 范围控制与路由的边界
- `devengine route` 为关键词规则 + PDE `pde parse` 并集，复杂/隐含意图可能误判；支持用户 `--mode` 覆盖，Agent 应简要说明理由。
- `scope change add` 的 10 维度影响分析是关键词启发式（明确标注为初步评估），不能替代架构师判断。
- 门禁 G0–G7 的记录/证据由 Agent 和用户维护，CLI 不强制阻止流程推进（没有硬性拦截文件锁），依赖 Skill 规则与 Agent 遵守；这是为保持灵活性而做的取舍。
- 面向个人单机使用，不支持多人协作冲突合并/远程审批。

### 5. 平台与运维
- 仅在 macOS 实测；Windows（`.cmd` + copy 模式）与 Linux 未实机验证。
- `devengine update apply` 是离线目录式更新，不是远程发布通道；不自动 `git pull/push`。
- 无后台服务/数据库（有意），状态全为文件。
- 本机上一条 PDE 建设仍存在的限制（Codex 原生依赖、视觉主观项需视觉模型、Windows/Linux 未测）继续有效，DevEngine 未改变 PDE 代码。

## 路线图（按优先级）

### P1（近期）
1. 在可用客户端（Claude Code / Cursor / OpenCode / 修复后的 Codex）中完成真实对话式触发与交接 E2E，并记录证据；Windows/Linux CI 跑 `node tests/run-tests.js`。
2. 可选安装 `gitleaks`（单二进制）与 `ruff`（uv tool）并验证 `devengine review` 外部工具路径；若提供 `devengine tools install --yes` 可进一步降低门槛（当前刻意不自动安装）。
3. 增加 `devengine change archive` 的显式包装与 `devengine scope change approve` 与 OpenSpec change 的关联（目前批准写入 `current_version.in_scope` 与决策记录，不自动改 `openspec/`）。
4. 更丰富的路由意图测试集（中文/英文/混合），评估误触发率与漏触发率。

### P2（中期）
5. 在 `.devengine/project.yaml` 增加 `quality.commands`（lint/typecheck/security）并在 `review` 中统一执行。
6. `devengine resume` 输出 `--compact`/`--section` 精细切片，支持不同模型上下文窗口预算。
7. `devengine learn` 与 Markdown 索引导出（供人阅读），保持 YAML 为权威。
8. 规范后端适配器接口抽象（`spec_backend` adapter）以便真正演示 Spec Kit 后端而不只是文档。

### P3（探索）
9. 可选 MCP wrapper 暴露 `devengine route/resume/review` 给纯 MCP 客户端。
10. 发布检查清单自动校验（读取 CHANGELOG/migrations 文件存在性），仍不自动发布。
11. 跨项目只读知识仪表盘（本地静态页）。
