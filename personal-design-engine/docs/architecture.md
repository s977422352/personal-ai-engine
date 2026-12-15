# 架构设计文档

## 1. 设计目标与约束

- **全局共享、项目解耦**：核心安装于 `$HOME/personal-design-engine`（或 `PDE_HOME`），不绑定任何业务项目；项目只保存项目特有设计与配置（`.pde/`、`DESIGN.md`）。
- **跨 Agent / 跨模型**：开放 Agent Skills 标准 + AGENTS.md/CLAUDE.md/GEMINI.md 托管区块 + 通用适配器；不依赖特定供应商、付费服务或在线模型。
- **离线核心**：Skill、知识库（含 UI UX Pro Max 数据与 134 参考）、模板、`pde review`（vendored playwright-core + 本地 Chrome + axe-core + Impeccable 二进制 + design.md lint）均离线可用。
- **渐进加载**：Tier 1 描述 → Tier 2 SKILL.md → Tier 3 按需 references/knowledge → Tier 4 按需脚本/截图。
- **单一权威来源**：规则/工作流/模板只在 PDE 仓库一处维护；适配器仅负责发现注册；第三方工具只提供测量/数据，不发指令。
- **可验证**：每项能力有实际验收测试与证据；不虚报能力。

## 2. 总体架构

```
Agent 客户端 (Claude Code / Codex / Cursor / ZCode / OpenCode / Gemini / Copilot / 其他 AGENTS.md 客户端)
  │  发现层：~/.claude/skills/…, ~/.zcode/skills/…, ~/.config/opencode/skills/…, ~/.cursor/skills/…, ~/.agents/skills/…（Codex/Gemini/Copilot，可被 adapters.disabled 停用） 符号链接/副本
  │          全局托管区块：~/.claude/CLAUDE.md, ~/.codex/AGENTS.md, ~/.config/opencode/AGENTS.md, ~/.gemini/GEMINI.md
  ▼
skills/personal-design-engine/SKILL.md  (Tier 2 核心契约 + 路由)
  ├─ references/  (Tier 3: routing, scoring, anti-patterns, design-direction, design-md-format, visual-review)
  ├─ workflows/   (new-project, redesign, component-design, design-review, visual-regression, design-learning)
  ├─ knowledge/   (design-systems, design-patterns, anti-patterns, accessibility, typography, color, interaction)
  ├─ templates/   (DESIGN.md, design-brief, design-tokens, acceptance-criteria, review-report)
  ▼ 需要执行/证据时 (Tier 4)
bin/pde → scripts/lib/cli.js
  ├─ config.js     默认配置 + local.yaml 合并；项目发现
  ├─ skill.js      Agent Skills frontmatter 校验（自实现）
  ├─ adapters.js   适配器状态、托管区块、备份、安装/卸载
  ├─ knowledge.js  ui-ux-pro-max 离线检索 + 参考包/本地知识/偏好检索
  ├─ project.js    项目扫描（技术栈/产品类型/设计规范）
  ├─ visual.js     截图/DOM 指标/axe/静态降级/基线 diff
  └─ review.js     Impeccable detect + DESIGN.md lint + 评分门禁 + 报告
  ▼
vendor/  只读第三方资产（见 dependency-lock.json）
  ├─ ui-ux-pro-max/     离线设计知识检索 (v2.15.0)
  ├─ awesome-design-md/ 134 份 DESIGN.md 参考
  ├─ design-md-spec/    Google DESIGN.md 规范
  ├─ agentskills-spec/  Agent Skills 规范
  └─ toolchain/node_modules/  impeccable, @google/design.md, playwright-core, axe-core, pngjs, pixelmatch
  ▼
~/.pde/  机器状态（不纳入仓库）
  ├─ adapters.json / versions/ 备份 / backups/ / reviews/ 临时输出
```

## 3. 关键架构决策（及理由）

| 决策 | 选择 | 理由 |
|---|---|---|
| 实现语言 | Node.js (>=18) 零运行时 npm 依赖 + 可选 Python 供 UI UX Pro Max 检索 | 本机及主流 Agent 开发机普遍有 Node；避免 Python 包安装；Python 缺失时知识检索可降级 |
| CLI 分发 | 仓库内 `bin/pde`（sh）与 `bin/pde.cmd`（Windows），PATH 可选符号链接 `~/.local/bin/pde` | 跨平台、无全局 npm 安装污染、易回滚（仓库即版本） |
| Skill 发现 | 原生 Agent Skills 目录符号链接 + 全局指令托管区块 | 符合各客户端官方文档；Windows 无符号链接权限时回退为同步副本；不复制核心规则 |
| 第三方 Skill | 不安装 Impeccable / UI UX Pro Max 的完整 Skill，只复用数据和检测器 | 避免多个 Skill 同时发出矛盾指令；避免干扰非 UI 任务 |
| UI UX Pro Max 复用 | vendor 其 `src/ui-ux-pro-max`（scripts+data，4MB） | 满足“优先复用现成工具链”，离线、无外部依赖、可通过 `pde search` 精确调用而不把 CSV 塞进上下文 |
| Impeccable 复用 | 仅用 `detect --json`（vendor npm 精确版本） | 确定性、无 LLM、可量化，适合作为 `pde review` 的客观来源 |
| DESIGN.md | 采用 Google design.md 规范 + 自带 linter | 机器可读 tokens + 人类理由；可校验、可导出、可 diff；已有 134 参考包 |
| 视觉测试 | vendored playwright-core + 本机 Chrome/Chromium，不依赖 MCP | 离线、无需 MCP 配置、比 MCP 更省上下文；同时提供 `pde mcp` 作为可选 |
| 评估体系 | 100 分制 + 三类证据隔离 + 非补偿门禁 + 覆盖权重 | 主观项不凭空打分；客观问题不能被总分抵消；透明显示 partial score |
| 偏好存储 | `taste-profile.yaml` 权威 + 生成 `personal-taste.md` + CLI | 文件可版本化/可审计/可手工修正；不依赖聊天记忆；`confirmed/inferred/principle` 区分 |
| 状态目录 | `~/.pde/`（可用 `PDE_STATE_DIR` 覆盖） | 与仓库版本目录解耦；测试可完全隔离；更新回滚备份集中存放 |
| 更新/回滚 | 整仓备份 + 覆盖应用 + `pde doctor` 冒烟 + 回滚恢复 | 简单可靠、可离线；默认需显式 `--yes`，不自动升级 |
| 隐私隔离 | 无遥测/无上传；`preferences/` 可用 git 忽略或独立私仓 | 共享仓库时可隔离私人审美数据 |

## 4. 数据流

### 4.1 UI 任务触发与工作流分档

1. Agent 匹配 Skill description 加载 `SKILL.md`（或在客户端内 `$personal-design-engine` / `/personal-design-engine`）。
2. `pde parse "<需求>"` 判断是否 UI 任务（非 UI → skip，不加载知识）。
3. UI 任务按规模选 Quick / Standard / Full；Full 执行 A–I 九阶段。
4. 研究阶段调用 `pde search`，把 ui-ux-pro-max 的推荐、参考包与适用偏好汇总（仅所需片段）。
5. 实现后用 `pde review <target>` 采集证据；如为桌面/移动壳应用，额外在真实运行环境验证。
6. 审查生成 `report.json` / `report.md`；可叠加 `--visual-findings`（必须附截图路径）。
7. 修复闭环 ≤3 轮，通过后保存决策/规范/基线（基线更新需 `--approve`）。

### 4.2 审查评分流

```
target (URL/file)
  ├─ playwright-core + Chrome → 3 视口 PNG + DOM metrics + axe-core + console/page errors + HTTP status
  ├─ 无浏览器 → static_checks_only（HTML 正则静态发现；不假称截图）
  ├─ Impeccable detect (本地文件/URL)
  ├─ @google/design.md lint (项目 DESIGN.md)
  └─ pixelmatch 基线对比 (若 .pde/screenshots/baseline 存在)
        ↓
  merge objective findings (dedupe by id, max severity)
        ↓
  score: 可客观评分维度 (visual_consistency, typography, space_and_layout, responsive, accessibility)
         主观维度 (information_hierarchy, interaction_efficiency, visual_craft) = null 直到有证据的视觉/用户输入
        ↓
  gates: critical accessibility / horizontal overflow / (optional console / baseline)
        ↓
  verdict: fail | needs_work | needs_visual_review | pass_with_notes | pass | incomplete
```

## 5. 渐进式上下文加载（实测体积）

| 层 | 内容 | 大致体积 |
|---|---|---|
| Tier 1 | Skill name + description | ~0.8 KB |
| Tier 2 | `SKILL.md` | ~8 KB |
| Tier 3 | 单个 reference / knowledge 文件 | 2–6 KB（按需） |
| Tier 4 | `pde search` 输出 / `pde review` 摘要 | 按需，不回灌整个数据库 |
| 不默认加载 | `vendor/ui-ux-pro-max/data/*.csv`（67+ 文件）、`vendor/awesome-design-md`（4.5MB） | 通过检索访问 |

## 6. 安全与隔离

- 浏览器使用独立 `browser.newContext()`，`headless`，不连接生产账户、不复用 cookie；测试 fixture 不包含真实业务数据。
- 浏览器进程即使启动后异常也由 `try/finally` 保证关闭（本次实测修复了一个泄漏点）。
- 全局配置写入前备份到 `~/.pde/backups/`；只修改 PDE 托管区块，不触碰用户其他配置（`settings.json` 等）。
- `pde uninstall --yes` 仅移除由 PDE 管理且状态记录为 managed 的项，并还原被托管区块包裹前的原文。
- 更新/安装/卸载/基线更新/MCP 配置均需显式确认参数。
- 运行时不会发起外部网络上传请求；`pde review` 仅访问给定目标 URL（本地文件或开发服务器）。
