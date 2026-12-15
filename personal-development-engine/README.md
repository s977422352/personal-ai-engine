# Personal Development Engine (DevEngine)

> 个人 AI 研发工程体系：安装在 `~/personal-development-engine`（可用 `DEVENGINE_HOME` 覆盖），所有项目共享，跨模型/跨 Agent 自动发现。**Personal Design Engine（PDE）作为独立 UI/UX 子系统保留并通过适配器引用，不被复制或修改。**

## 解决什么问题

容易产生想法后直接编码、缺少需求验证与产品定义、研究与开发边界不清、开发中不断加功能、UI/架构/功能返工、缺少阶段验收与发布标准、换模型丢上下文、经验不复用、陷入持续优化而非交付。DevEngine 用「模式路由 + OpenSpec 规范后端 + 持久化状态/交接 + 范围控制 + 阶段门禁 + 质量证据 + 经验库」把这些收敛成可执行的个人流程。

## 30 秒上手

```bash
devengine doctor                       # 自检（PDE 适配、OpenSpec、工具链、适配器）
devengine route "我有个想法，想做一个…"  # Explore/Quick/Standard/Full/Rescue/skip 模式建议
devengine init                         # 初始化项目级研发资产（.devengine/ + openspec/，不复制全局知识库）
devengine resume                       # 跨模型交接摘要（写入 .devengine/handoff.yaml 与 AGENTS.md 快照）
devengine review --run-tests --ui http://localhost:3000   # 质量审查（PDE 视觉 + 可用安全工具 + 内置检查）
```

`devengine` 已在 `~/.local/bin/devengine`；若不在 PATH 用 `~/personal-development-engine/bin/devengine` 或 `export PATH="$HOME/personal-development-engine/bin:$PATH"`。

## 选型结论（2026-12-15 调查）

| 候选 | 结论 | 理由 |
|---|---|---|
| **OpenSpec v2.4.1**（MIT，活跃） | **默认规范后端（vendored，轻适配）** | 轻量、brownfield 友好、`openspec/specs` + `changes` + CLI JSON 契约、支持 30+ Agent（含 zcode/codex/claude/cursor/gemini/opencode/copilot）、无需额外运行时 |
| **Spec Kit v1.5.0**（MIT） | 可选替代后端（不默认安装） | 偏重 SDD 阶段/constitution/扩展；需 Python≥3.11+uv；两套规范不同时启用 |
| **Superpowers v7.1.0**（MIT） | 不安装完整 Skill，仅吸收方法 | 自带会争抢自动触发的完整 skills 框架/hooks；吸收“先澄清→红绿 TDD→系统化调试→完成前验证” |
| **BMAD Method v7.2.1**（MIT） | 不安装，仅吸收方法 | 多角色 agent 体系与独立安装树 `_bmad/`，与 DevEngine 路由重叠且更重；吸收 Fast Lane/Full Depth 分级、显式决策、复盘 |
| **GSD**（get-shit-done） | 不采用 | 原仓库已归档并迁移到 `open-gsd/gsd-core` |
| **ADR 模板库** | 参考规范，不 vendor 内容 | 仓库许可为 mixed/CC-BY-NC-SA（GitHub NOASSERTION）；自写原创 ADR 模板 |
| **ruff / semgrep / gitleaks / trivy** | 可选本地工具（未安装） | `devengine review` 自动探测并调用；缺失记为 gap；内置离线密钥扫描兜底 |
| **PDE v1.0.0** | 独立子系统（适配器引用） | 不复制设计知识/审美；`engines/design/adapter.yaml` + `scripts/lib/pde.js` |

详细对比、职责边界与许可证见 [`docs/open-source-survey.md`](docs/open-source-survey.md)、[`config/dependency-lock.json`](config/dependency-lock.json)。

## 目录结构

```
personal-development-engine/
├── README.md / AGENTS.md / VERSION / CHANGELOG.md / LICENSE
├── bin/devengine, bin/devengine.cmd
├── config/{defaults.yaml, local.example.yaml, dependency-lock.json}
├── skills/personal-development-engine/{SKILL.md, references/}
├── engines/{product,specification,design,architecture,development,quality,release,knowledge}/
├── workflows/{explore,quick,standard,full,rescue,review,release,scope-change,handoff}.md
├── templates/{IDEA,RESEARCH,USER-FLOWS,ARCHITECTURE,ROADMAP,RELEASE-CHECKLIST,RETROSPECTIVE,ADR,TEST-PLAN,change-brief}.md
├── policies/{engineering-discipline,security-and-release,knowledge-and-privacy,agent-context-policy}.md
├── adapters/{claude-code,codex,gemini,cursor,opencode,copilot,generic}/
├── scripts/lib/{cli,util,config,pde,openspec,scanner,router,scope,handoff,quality,adapters,knowledge}.js
├── tests/{run-tests.js, fixtures/}
├── docs/
└── vendor/tools/   # @fission-ai/openspec 2.4.1（MIT，精确锁定，遥测关闭）
```

## 统一研发流程与五种模式

`devengine route "<需求>"` 自动选择并说明理由（用户可 `--mode` 覆盖）；UI/UX 任务自动路由至 `personal-design-engine` (PDE)，纯知识问答不加载流程。

- **Explore**：想法管理（Phase 0）+ 产品探索/隔离 PoC（Phase 1）→ G0 建议 proceed/adjust/pause/stop。不自动开始正式开发。
- **Quick**：小功能/简单 Bug/局部修改 → 明确修改范围 + 实现 + 必要测试；不生成大量文档。
- **Standard**：普通功能/中等变更 → OpenSpec 需求规范 → 技术方案 → 任务 → 实现(测试) → 质量 → 验收（G1/G4/G5）。
- **Full**：新产品/核心业务系统/大规模重构 → Phase 0–10 全生命周期 + G0–G7 门禁；UI 设计由 PDE 执行（Phase 4）。
- **Rescue**：接管无文档/混乱/停滞旧项目 → 逆向理解 → 技术债评估 → 恢复可运行基线 → 最小规范 → 渐进改进；禁止默认推倒重来（G3/G4/G5）。

阶段门禁不是僵化瀑布：允许独立任务并行/阶段重叠；阻塞项必须记录（`devengine gate Gx blocked --note "..."`）。仅重大方向/范围变化/不可逆决策/生产发布/额外权限需要用户确认。

## 核心命令

| 命令 | 作用 |
|---|---|
| `devengine init [dir] [--mode explore|quick|standard|full|rescue] [--product-type commercial|个人工具|技术实验|legacy]` | 初始化 `.devengine/`、`openspec/`、文档目录、AGENTS.md 摘要；不复制全局知识库 |
| `devengine route "<需求>" [--json] [--mode]` | 研发模式路由与 UI 委派判定 |
| `devengine status [--json]` / `devengine resume [--json]` | 项目状态；跨模型交接（写 handoff.yaml + AGENTS.md 快照） |
| `devengine doctor [--json]` | 健康检查 |
| `devengine scope add|list|set|impact|version ...` | 统一需求池（must/optional/next/explore/rejected）与版本范围/DoD |
| `devengine scope change add|approve|reject|defer|list` | 变更请求 + 10 维度影响分析；批准后才进入当前版本 |
| `devengine gate <G0-G7> <passed|blocked|pending|intentionally_skipped> [--evidence ..] [--note ..]` / `devengine gate` | 阶段门禁；G5/G6 需真实验证证据；人工豁免用 `waived --authorized-by --reason --risk --scope --expires` |
| `devengine phase <phase> [--next ".."]` / `devengine task <id> --status done|in_progress|blocked|todo` / `devengine issue <known_issues|risks|blockers> "..."` | 生命周期阶段、任务、问题记录 |
| `devengine change new|use|status|list|validate|instructions|archive ...` | 薄适配 OpenSpec CLI（单一需求/任务权威；遥测关闭） |
| `devengine review [--run-tests] [--ui <url|file>] [--visual-findings f.json] [--import-pde-report r.json] [--no-ui] [--independent] [--required-tools ..] [--skip-tool ..]` | 质量审查：统一 check 状态 `pass|fail|incomplete|not_applicable|error`，仅全通过才退出 0；自动判断 UI 审查必需性；绑定代码+需求+策略快照 |
| `devengine state check [--fix]` / `devengine state repair` | OpenSpec↔state↔handoff↔AGENTS 一致性检测/修复；损坏 state 备份重建 |
| `devengine adr new "标题" [--context --options --decision --consequences --revisit --status]` / `adr list` | 架构决策记录 |
| `devengine learn add|verify|promote|reject|list` / `learn pref add|list|archive` | 跨项目研发经验库（project/global × verified/unverified）与工程偏好 |
| `devengine sync [--adapter ..] [--all] [--method auto]` | 幂等注册全局 Skill + `DEVENGINE:BEGIN/END` 托管区块（不触碰 PDE 区块） |
| `devengine update check|apply --target <dir> --yes|list` / `devengine rollback [ver]` | 备份、更新、doctor 冒烟、回滚 |
| `devengine uninstall --yes [--remove-mcp]` | 仅清理 DevEngine 注册项，保留仓库/知识/PDE |
| `devengine validate-skill` / `devengine mcp status` | Skill 校验；MCP 非必需（复用 PDE 可选） |

## 项目级研发资产（按需，不造空文档）

```
<project>/
├── AGENTS.md                     # 项目约定 + DEVENGINE:HANDOFF 快照
├── DESIGN.md / docs/design/      # UI 规范（PDE 负责）
├── docs/{product,design,architecture/adr,planning,quality,release}/
├── openspec/{specs,changes,config.yaml}   # OpenSpec 唯一规范后端
└── .devengine/{project.yaml,state.yaml,handoff.yaml,backlog.yaml,decisions/,reviews/}
```

## 全局 Agent 自动发现

已注册到 `~/.claude/skills/personal-development-engine`、`~/.config/opencode/skills/personal-development-engine`（独立目录）、`~/.zcode/skills/personal-development-engine`、`~/.cursor/skills/personal-development-engine`，并在 `~/.claude/CLAUDE.md`、`~/.config/opencode/AGENTS.md` 追加 **独立** `DEVENGINE` 托管区块（写入前备份，`sync` 幂等）。ZCode 本会话已实际加载 `personal-development-engine`。**Codex 在本机通过 `config/local.yaml` 的 `adapters.disabled: [codex]` 停用**：`devengine sync` 不会向 `~/.codex/AGENTS.md` 或 `~/.agents/skills` 写入，并会清理既有 DEVENGINE 注册。未安装的客户端（Gemini CLI/Copilot）仅生成适配器定义。

## 文档

- [方法论研究](./docs/methodology.md)
- [开源调查与选型](./docs/open-source-survey.md)
- [架构设计](./docs/architecture.md)
- [安装与使用](./docs/usage.md)
- [日常提示词](./docs/prompts.md)
- [更新/回滚/卸载](./docs/operations.md)
- [已知限制与路线图](./docs/limitations-roadmap.md)
- [测试结果与验收证据](./docs/test-report.md)
