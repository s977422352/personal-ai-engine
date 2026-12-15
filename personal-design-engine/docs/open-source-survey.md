# 开源项目调查与选型报告

调查日期：2026-12-15。通过 GitHub API、浅克隆源码审查、npm registry 元数据与官方文档获取真实状态。许可证、星级、维护活跃度均为当日快照；依赖锁定见 `config/dependency-lock.json`。

## 1. 核心项目

| 项目 | 版本 / Commit | 许可证 | 维护状态 | 真实能力 | 选型 |
|---|---|---|---|---|---|
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | v4.13.16（engine 0.1.51）`41a6f56` | Apache-2.0 | 极活跃（2026-12-14 提交，126k★） | 面向编码 Agent 的设计词汇 + 24 条命令；**确定性 AI-slop 检测器 `impeccable detect`**（63 条规则，无 LLM、无 API key）；完整 skill/hooks/live mode | **推荐组件（部分集成）**：仅 vendor npm 包并调用 `detect --json`。**不安装**其完整 Skill 与自动 hook，避免与 PDE 核心规则冲突或干扰非 UI 任务 |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | v2.15.0 `8b1c526` | MIT | 极活跃（2026-12-15） | 本地离线 BM25 设计知识库：80 风格（51 active）、194 产品画像/调色板/推理规则、74 字体搭配、141 UX 指南、105 图标、25 图表、23 技术栈；`search.py --design-system/--domain/--stack`；另有 `stack/scripts/design-audit.mjs` 独立审计脚本（Playwright + 启发式检查） | **推荐组件（深度集成）**：vendor `src/ui-ux-pro-max` 的脚本+数据（4MB，无第三方 Python 依赖），由 `pde search` 调用。**未覆盖**用户原有 `~/.agents/skills/ui-ux-pro-max`（旧版 67 风格），也**未安装**其独立 Skill 以免重复指令；其 `design-audit.mjs` 思路（多视口截图+溢出/焦点/标签/对比度检查）被 PDE 自研审查器吸收并扩展 |
| [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | snapshot 2026-12-11 `f263c87` | MIT | 活跃（140k★） | 134 份真实产品视觉语言分析的 `DESIGN.md`（YAML tokens + 设计理由）；Markdown 即格式 | **推荐组件（参考数据）**：全部 vendor 为只读设计参考包，`pde search` / `pde list refs` 检索；明确标注为灵感/词汇来源而非原创品牌规范 |
| [google-labs-code/design.md](https://github.com/google-labs-code/design.md) | v0.5.0 `326ec86` | Apache-2.0 | 活跃 | `DESIGN.md` 格式规范；CLI `lint` / `diff` / `export`（DTCG、CSS vars、Tailwind）；校验 token 引用与 WCAG 对比度 | **推荐组件（集成）**：vendor npm 包 + 规范文档；`pde review` 自动 lint 项目 `DESIGN.md`；模板遵循其格式 |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | `6d2551e`（npm 0.0.87） | Apache-2.0 | 活跃 | MCP 浏览器自动化；README 自身指出 coding agent 更推荐 CLI+skills 以节省上下文 | **可选组件**：`pde mcp install --yes` 可选注册 `pde-playwright`（备份+托管区块）；**PDE 截图不依赖 MCP**，默认不装 |
| [agentskills/agentskills](https://github.com/agentskills/agentskills) | snapshot 2026-11-04 `83021e2` | Apache-2.0 | 稳定规范（142 open issues） | Agent Skills 目录结构与 `SKILL.md` 规范（字段约束、命名规则） | **必需规范**：vendor 规范文档；`scripts/lib/skill.js` 实现校验器（不引入 Python 依赖） |
| [microsoft/playwright](https://github.com/microsoft/playwright) | npm `playwright-core` 1.66.0 `126d29c` | Apache-2.0 | 极活跃 | 跨浏览器自动化、多视口截图 | **必需（视觉）**：vendor `playwright-core`（不下载额外浏览器，使用本机 Chrome）；无浏览器时静态降级 |

## 2. 可选扩展项目（评估后不纳入 MVP）

| 项目 | 许可证 | 评估结论 | 原因 |
|---|---|---|---|
| attentiondotnet/open-design | Apache-2.0 | 不采用（以后可评估） | Electron 桌面应用，克隆约 415MB，README 指向收费云服务与独立账号体系；功能与 PDE 原型/设计系统重叠。当前个人 CLI 工作流不需要重型 GUI |
| penpot/penpot | MPL-2.0 | 不采用 | 需要自托管服务栈（Clojure/Postgres/Redis），违背“无长期服务”原则，超出 MVP |
| penpot/penpot-mcp | MPL-2.0 | 不采用 | **仓库已归档**（`archived: true`，最后提交 2026-03-19），且依赖 Penpot 服务 |
| ZSeven-W/openpencil | MIT | 不采用 | AI 原生矢量设计画布应用，重型且与原型能力重叠 |
| github/replica | MIT | 不采用 | 面向 GitHub Copilot app / Replica Hub 的原型协作服务，强绑定外部服务 |
| vercel-labs/agent-skills | 根目录**无 LICENSE 文件**（各 zip 许可需单独核对） | 不采用（许可证不明 + 平台特定） | React/Next/Vercel 平台技能，非核心设计治理；许可证不明确存在合规风险 |
| dequelabs/axe-core | MPL-2.0 | **集成（视觉审查）** | 自动可访问性审计引擎 4.14.1，`pde review` 注入页面运行；MPL 允许作为独立文件使用（未修改） |
| storybookjs/storybook | MIT | 可选（按项目） | 组件工作坊，属于业务项目内工具，不应成为 PDE 全局依赖 |

## 3. 工作流参考（有界借鉴，未安装运行）

| 参考 | 借鉴内容 | 未采用部分 |
|---|---|---|
| Impeccable 的 craft-floor / critique-rubric / `init`→`PRODUCT.md` / `document`→`DESIGN.md` / 状态分层 | “先规划后写码”、证据约束、设计词汇与反模式列表、按模式（Persuade/Operate/Read/Experience）区分野心 | 其完整 skill、hooks、live mode、24 条命令菜单（避免与 PDE Skill 争抢触发与指令冲突） |
| UI UX Pro Max 的 design-audit.mjs | 多视口（360–1920）截图、水平溢出、未定尺寸媒体、tap target、可访问名称、标题结构、viewport meta、console error、近似对比度检查 | 直接安装其脚本（改为 PDE 自研 `review.js`，增加 axe-core、Impeccable 集成、评分与门禁；其脚本依赖外置 `playwright` 包） |
| github.ru 调研中发现的 `agents.md` 实践 | `AGENTS.md` 作为发现保障、DESIGN.md 作为视觉规范 | — |

## 4. 设计系统参考资料（仅知识引用，不 vendor 代码）

JetBrains Ring UI、Microsoft Fluent UI、GitHub Primer、IBM Carbon、Vercel Geist、Material Design 3、Radix UI、shadcn/ui —— 已梳理为 `knowledge/design-systems/overview.md` 的场景化选择表与可迁移原则。

## 5. 职责边界与冲突规避

| 层 | 唯一权威 | 职责 |
|---|---|---|
| 规则/路由 | `skills/personal-design-engine/SKILL.md` + `references/` | 决定何时触发、Quick/Standard/Full、优先级、验收标准 |
| 知识 | `knowledge/` + vendored UI UX Pro Max 数据 + 134 参考包 | 提供设计研究与模式素材（只读数据） |
| 执行工具 | `pde review`（playwright-core + axe-core + Impeccable detect + design.md lint + pixelmatch） | 客观测量与报告，不发出设计指令 |
| 个人偏好 | `preferences/taste-profile.yaml` | 用户确认的偏好，作用域化 |
| 客户端发现 | `adapters/*/adapter.yaml` + 托管全局区块 | 只做发现/注册/调用，不复制核心规则 |

## 6. 第三方依赖安全审查记录

- 所有 npm 包以**精确版本**安装（`npm install --ignore-scripts --no-audit --no-fund`），生成 `package-lock.json`（104 个包，含 integrity 哈希）。
- 未执行任何来源不明的远程安装脚本（未使用上游 `curl | bash` / `npx xxx install` 安装器）。
- 审查过的脚本：
  - `vendor/ui-ux-pro-max/scripts/{search.py,core.py,design_system.py}`：Python 标准库实现，仅读取本地 CSV，无网络调用、无写入（除非显式 `--persist`）。
  - `vendor/toolchain/node_modules/impeccable/cli/bin/cli.js`：按 `engine-checksums.txt` 校验本地原生二进制；PDE 只调用 `detect --json`。
  - `@google/design.md` CLI：本地解析/lint，无网络。
  - playwight-core：本地 headless 浏览器驱动。
- 未向任何第三方服务注册、上传或配置 webhook；无遥测代码（测试项 16 静态检查）。
- 已知风险提示：`@playwright/mcp@0.0.87` 依赖 `playwright@1.67.0-alpha-*`（上游 SDK 预发布依赖），因此列为可选且默认不安装。

## 7. 版本与许可证快照

完整记录（含 commit、commit_date、license_file、用途、未采用原因）见 [`config/dependency-lock.json`](../config/dependency-lock.json)。
