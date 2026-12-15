# 开源项目调查与选型报告（DevEngine）

调查日期：2026-12-15。来源：GitHub API、浅克隆源码审查、npm/PyPI registry、官方 README/文档。版本/许可证/Commit 快照见 `config/dependency-lock.json`。

## 1. 核心候选逐一核查

| 项目 | 最新稳定版 / 调查时状态 | 许可证 | 维护活跃度 | 实际能力（源码/文档核实） | 依赖与安全 | 跨 Agent 兼容 | 结论 |
|---|---|---|---|---|---|---|---|
| [github/spec-kit](https://github.com/github/spec-kit) | PyPI `specify-cli` 1.5.0（release v1.5.0, 2026-12-09）；源码 pyproject 为 1.5.1.dev0，commit `88a1d6c` | MIT | 活跃（2026-12-14 提交，155k★） | SDD 完整流程：`constitution → specify → plan → tasks → implement → converge`；扩展/预设/工作流/捆绑/目录；内置 `assess`（想法评估）与 `bug`（bug 修复）扩展；大量模板 | **Python ≥3.11 + uv**；运行时依赖 typer/click/rich/pyyaml/mcp/pydantic/lark 等；安装器执行 `uv tool install` | 支持多种 Agent 集成 | **可选替代后端（不默认装）**：能力强但重、偏 process-heavy、Python 工具链；与 OpenSpec 职责重叠，同时启用会两套规范冲突 |
| [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | npm `@fission-ai/openspec` **2.4.1**（release v2.4.1, 2026-12-12），commit `3a36996` | MIT | 极活跃（2026-12-15 提交，77k★） | `openspec/specs`（真相）+ `openspec/changes/<id>/`（proposal/specs delta/design/tasks）；CLI `new change/status/list/validate/instructions/archive` 带 `--json`；默认 profile `core`（explore/propose/apply/update/sync/archive）；30+ 工具集成（含 zcode/codex/claude/cursor/gemini/opencode/github-copilot） | **Node ≥22.20**（本机 22.20.0 满足）；npm 包 2.75MB、13 直接依赖、66 包 22MB；MIT；有匿名 telemetry 但可 `OPENSPEC_TELEMETRY=0` 关闭 | 原生支持 30+ 工具 | **✅ 默认规范后端（vendored + 薄适配）** |
| [obra/superpowers](https://github.com/obra/superpowers) | v7.1.0（2026-12-12），commit `522986d` | MIT | 极活跃（338k★） | 完整 Agent 方法论与 **15 个技能**（brainstorming/writing-plans/TDD/systematic-debugging/requesting-code-review/verification-before-completion/subagent-driven-development 等 3,484 行 SKILL），带 hooks、多客户端插件与可选 subagent 流程 | Shell/文档为主；README 披露“optional visual companion telemetry”（可 `SUPERPOWERS_DISABLE_TELEMETRY` 关闭）；免费 | Claude/Codex/Cursor/OpenCode/Gemini/Copilot 等 | **❌ 不安装完整 skill**：会自动触发并与 DevEngine 路由/流程竞争；**吸收原则**（先澄清→计划→红绿 TDD→系统调试→完成前验证）写入 DevEngine 工作流 |
| [bmad-code-org/BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | v7.2.1（commit `466d382`, 2026-12-12） | **MIT**（GitHub API 误报 NOASSERTION；仓库 LICENSE 文件为 MIT） | 极活跃（56.7k★） | 多角色 Agent 体系（PM/Architect/Dev/QA/UX）与模块（core-tools/method/founder/creative/toolsmith/tea/loop）；Fast Lane（小改动直接 build）与 Full Depth（澄清→规划→分片→构建→验证）；`_bmad/custom` 定制；installer 需 Node+uv | Python/Node/uv；仓库 17MB、skills 多模块；安装器写入 `_bmad/` 与 skills | 基于 Agent Skills，多工具 | **❌ 不安装**：重型多角色流程与完整 installer 会和 DevEngine 重复并加重上下文；**吸收** Fast Lane/Full Depth 分级、显式决策传递、retrospective 作为 DevEngine 模式与模板的依据 |
| [gsd-build/get-shit-done](https://github.com/gsd-build/get-shit-done) | **仓库已归档** `archived: true`（最后提交 2026-05-31，1.50.0-canary），README 声明迁移到 `open-gsd/gsd-core`（12k★，活跃，MIT） | MIT | **原仓库不再维护** | 原仓库有大量 workflow 命令（map-codebase/plan/execute/verify 等）与 agent 体系 | npm 包 get-shit-done-cc | Claude Code 为主 | **❌ 不采用**（上游迁移/归档，非稳定维护目标；如需可在未来评估 open-gsd/gsd-core） |
| [architecture-decision-record/architecture-decision-record](https://github.com/architecture-decision-record/architecture-decision-record) | 2026-12-04 提交 `0df435f` | **Mixed / NOASSERTION**：LICENSE.md 为 CC-BY-NC-SA-4.0 / OGL-UK-3.0 可选；模板目录含 apache-2.0/bsd-3/gpl/mit 等逐文件许可；CC-BY-NC-SA 含**非商业**限制 | 活跃（17.6k★，文档仓库 249MB） | ADR 模板大全/示例/教程（Nygard、MADR、Tyree、 arc42 等） | 纯内容仓库（网站） | 无 | **参考格式，不 vendor**：自写原创 ADR 模板（Status/Context/Options/Decision/Consequences/Revisit）遵循 MADR/Nygard 通用结构，避免混合/非商业内容进入共享资产 |
| [agentskills/agentskills](https://github.com/agentskills/agentskills) | 规范快照（同 PDE） | Apache-2.0 | 稳定 | Agent Skills `SKILL.md` 规范 | — | — | **沿用（PDE 已 vendor 规范）**：DevEngine Skill 按同规范编写并用 `devengine validate-skill` 校验 |
| [microsoft/playwright](https://github.com/microsoft/playwright) | playwright-core 1.66.0（同 PDE） | Apache-2.0 | 极活跃 | E2E/截图 | 已在 PDE vendored | — | **复用 PDE**：DevEngine 不重复安装/实现 UI 截图审查 |
| [astral-sh/ruff](https://github.com/astral-sh/ruff) | 0.17.7（2026-12-10） | MIT | 极活跃 | Python lint/format | 本机未安装（无 pip/brew 的 ruff） | CLI | **可选本地工具（不默认安装）**：`devengine review` 检测到才运行 |
| [semgrep/semgrep](https://github.com/semgrep/semgrep) | v1.189.0（2026-12-09） | **LGPL-2.1** | 活跃 | 多语言静态分析；`--config auto` 需网络 | 本机未安装 | CLI | **可选（不默认安装）**：仅用户自行安装后调用；LGPL 独立进程调用可接受；网络使用在报告标注 |
| [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | v8.30.1（2026-03-21） | MIT | 活跃 | 密钥泄露扫描 | 本机未安装 | CLI | **可选（不默认安装）**：DevEngine 提供内置离线密钥正则扫描兜底 |
| [aquasecurity/trivy](https://github.com/aquasecurity/trivy) | v0.77.0（2026-12-01） | Apache-2.0 | 活跃 | 依赖漏洞/SBOM/配置扫描 | 本机未安装；漏洞库更新需网络 | CLI | **可选（不默认安装）**：检测到才运行；缺失作为 gap |
| **Personal Design Engine (PDE)** | v1.0.0（本机已装） | MIT | 本地自有 | UI/UX 设计子系统：知识库、审美、工作流、截图与视觉审查 | 已 vendored 工具链 | 已注册多客户端 | **✅ 独立子系统通过适配器引用**：不复制、不迁移、不修改 |

## 2. 五个重点项目的职责重叠比较

| 能力 | Spec Kit | OpenSpec | Superpowers | BMAD v7 | GSD（归档） | DevEngine 承担 |
|---|---|---|---|---|---|---|
| 产品定义 / 想法评估 | 有 `assess` 扩展 | `explore` + proposal | brainstorming 技能 | analyst / PM / founder 模块 | discovery-phase | `workflows/explore.md` + IDEA/RESEARCH 模板 + G0（轻量、不重复上游文档格式） |
| 需求/变更管理 | spec.md + clarify | **`specs/` + `changes/` delta** | spec 写作 | PRD/规范模板 | specs | **OpenSpec（唯一后端）** |
| 任务规划 | tasks.md + plan | **tasks.md（checklist）+ status JSON** | writing-plans | 分片/工单 | plan/phase | OpenSpec tasks + `devengine task` 状态引用 |
| 上下文/跨会话 | `.specify/memory/constitution` | config/context + change 文件夹 | 技能内约定 | 共享项目上下文 | `.planning/` context | **`.devengine/state.yaml` + `handoff.yaml` + `resume`**（唯一状态） |
| 测试 | 原则（constitution） | 不强制（verify 可选） | **红绿 TDD 技能** | QA agent/TEA 模块 | add-tests | Phase 7 TDD 按任务选择 + `review --run-tests` 真实执行 |
| 代码审查 | checklist/analyze | 无（verify 可选） | **requesting/receiving-code-review** | code-review agent | code-review | `devengine review --independent` + 评审独立性显式声明 |
| 研发工作流路由 | 固定 SDD 阶段/扩展 | 流体 actions（core profile） | 技能自动触发 | Fast Lane / Full Depth | 多 workflow 命令 | **5 模式路由**（explore/quick/standard/full/rescue/skip）+ 用户覆盖 |
| 对 PDE 的设计衔接 | 无 | 无 | 无 | 有 UX designer agent | 无 | **PDE 适配器**（engines/design/adapter.yaml + `pde` CLI 委托） |
| 安装复杂度 | Python≥3.11+uv + 运行时依赖 | Node≥22.20，单个 npm 包 | 插件/多客户端安装+可选遥测 | Node+uv+installer 写 `_bmad/` | 已归档 | Node only + vendored OpenSpec 22MB（无全局安装） |

**结论**：同一职责只选一个权威实现 —— 规范/变更/任务 = OpenSpec；意图/任务路由 = DevEngine；设计 = PDE；其余工具只作可选质量工具。Superpowers/BMAD 的思想被吸收进工作流而不安装其 Skill，避免自动触发冲突与重复规范。

## 3. 职责边界（避免冲突）

| 层 | 权威来源 | 说明 |
|---|---|---|
| 全局研发规则/路由/生命周期/门禁 | DevEngine `skills/personal-development-engine/SKILL.md` + `workflows/` + `policies/` | 唯一 |
| 需求/变更/规范/任务 | **OpenSpec** (`openspec/specs`, `openspec/changes`) | DevEngine 只做薄适配（`scripts/lib/openspec.js`），不重新实现、不复制第二份 spec/task |
| 项目运行状态/交接 | `.devengine/state.yaml`（唯一）+ `.devengine/handoff.yaml`（生成快照） | 不在多个 md 重复状态 |
| UI/UX 设计规范/知识/审美/视觉审查 | **PDE**（`~/personal-design-engine`） | `engines/design/adapter.yaml` 唯一接口；DevEngine 零复制 |
| 架构决策 | DevEngine ADR（`.devengine/decisions/` 索引 + `docs/architecture/adr/`） | 只记关键决策 |
| 跨项目研发经验 | DevEngine `engines/knowledge/store.yaml` | 默认 project/unverified；global verified 需证据；不混入源码/密钥 |
| 可选质量工具 | 用户本机 ruff/semgrep/gitleaks/trivy | 检测到才运行；缺失报 gap |
| 客户端发现 | `adapters/` + `DEVENGINE:BEGIN/END` 托管区块 | 与 `PDE` 区块并存互不触碰 |

## 4. 为什么不默认安装 Spec Kit（何时选它）

- **默认选 OpenSpec**：Node 原生（无需 Python 虚拟环境/uv）、更轻、CLI 的 `--json` 契约对 Agent 友好、brownfield delta 规范更适合个人多个演进项目、与 PDE 的 Node 工具链一致。
- **Spec Kit 适合**：greenfield 且想要 constitution + 严格 plan/tasks/converge 的团队型流程，或用户已熟悉该工作流。切换方式：项目 `.devengine/project.yaml` 设 `spec_backend: spec-kit`，由用户自行 `uv tool install specify-cli` 并在项目 `specify init`；DevEngine 不会再同时使用 OpenSpec 作为该项目的规范源（不会自动迁移旧 openspec 文档）。

## 5. 安全审查与许可记录

- 未执行任何远程安装脚本（`curl | sh` / `npx xxx install` 均未用于安装；仅 `npm install --ignore-scripts` + 精确版本 + package-lock integrity）。
- OpenSpec 遥测：`scripts/lib/openspec.js` 强制 `OPENSPEC_TELEMETRY=0`，并在本机 `~/.config/openspec/config.json` 设 `telemetry.enabled=false`。
- 未安装 Superpowers/BMAD（其遥测/多角色体系不进入本机）；GSD 已归档不用。
- 所有许可证/版本/Commit/用途在 `config/dependency-lock.json`；未采用项记录了原因（含 ADR 仓库 mixed 许可、semgrep LGPL、gitleaks/trivy 未安装等）。
- 未向第三方上传源码、截图或偏好。
