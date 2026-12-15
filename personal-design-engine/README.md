# Personal Design Engine (PDE)

> 个人 UI/UX 设计基础设施：安装在 `~/personal-design-engine`（可用 `PDE_HOME` 覆盖），所有项目共享，跨模型 / 跨 Agent 客户端自动发现，离线可用，版本化、可回滚。

## 它解决什么问题

- AI 生成 UI 模板化、廉价感、风格不一致；
- 无法把个人审美转成模型可执行的设计约束；
- 模型跳过设计方案直接写代码；
- 缺少真实截图、视觉审查与自动化闭环；
- 每个新项目重复描述设计要求，修改界面还容易破坏业务逻辑。

PDE 把这些收敛为**一个全局 Skill + 一套统一工作流 + 可验证的审查评分 + 可沉淀的个人审美档案**。

## 30 秒上手

```bash
# 自检（全部离线）
~/personal-design-engine/bin/pde doctor

# 把全局 Skill 同步到已安装的 Agent 客户端（幂等，写入前自动备份）
~/personal-design-engine/bin/pde sync

# 查看当前项目状态与工作流模式建议
pde status
pde parse "帮我美化登录页，调整按钮间距和配色"

# 初始化项目级设计资产（可选；不初始化也能被全局发现）
cd my-app && pde init --product-type dashboard

# 对运行中的页面或 HTML 执行真实截图 + 可访问性 + 反模式 + 审查评分
pde review http://localhost:5173
pde review ./dist/index.html --json

# 批准后保存截图基线；之后自动像素对比
pde baseline save http://localhost:5173
```

若 `pde` 不在 `PATH`，使用 `~/personal-design-engine/bin/pde` 或将其 `bin/` 加入 `PATH`：

```bash
# macOS / Linux (~/.zshrc 或 ~/.bashrc)
export PDE_HOME="$HOME/personal-design-engine"
export PATH="$PDE_HOME/bin:$PATH"
# Windows PowerShell:
# $env:PDE_HOME="$HOME\personal-design-engine"; $env:Path="$PDE_HOME\bin;$env:Path"
```

## 自动触发：打开任意项目提出 UI 需求

安装并 `pde sync` 后，在你已安装的 Agent 客户端里直接提出 UI/UX 需求即可：

- 触发场景（中英文）：UI 设计、UX 设计、前端页面开发、界面重构、美化页面、软件界面开发、交互设计、组件设计、Dashboard 设计、Web/桌面/移动端界面、Design System、视觉审查、UI Bug、响应式布局、UI 一致性优化、frontend design、visual review、interface redesign 等。
- 非 UI 任务（纯算法、后端、数据库、运维）**不会**加载完整设计知识库。
- 工作流自动分档：**Quick**（小修：读现有规范→局部修改→截图/测试→简要审查）、**Standard**（普通新页面/功能界面/中等重构）、**Full**（新产品/整套重构：A 项目扫描→B 设计研究→C 三套实质不同方案+隔离原型→D 规范冻结 DESIGN.md→E 工程实现→F 真实视觉反馈→G 独立审查→H 最多 3 轮修复→I 资产沉淀）。

日常使用提示词见 [docs/usage-prompts.md](docs/usage-prompts.md)。

## 全局发现机制

| Agent 客户端 | Skill 全局目录 | 全局指令文件（托管区块） | 本机状态 |
|---|---|---|---|
| Claude Code | `~/.claude/skills/personal-design-engine` (`~/.claude/skills` 原生支持符号链接) | `~/.claude/CLAUDE.md` | 已安装 2.1.220，已注册并发现 |
| OpenAI Codex CLI / App | `~/.agents/skills/personal-design-engine`（未启用时为 `adapters.disabled`） | `~/.codex/AGENTS.md` | **本机已停用**：`config/local.yaml` 中 `adapters.disabled: [codex]`；`pde sync` 跳过并清理，不再写入 Codex |
| Gemini CLI | `~/.gemini/skills/personal-design-engine`（`~/.agents/skills` 为官方别名） | `~/.gemini/GEMINI.md` | 未安装客户端，适配器定义就绪 |
| OpenCode | `~/.config/opencode/skills/personal-design-engine`（独立目录） | `~/.config/opencode/AGENTS.md` | 仅检测到桌面/配置，运行待验证 |
| Cursor | `~/.cursor/skills/personal-design-engine` | 无标准全局 AGENTS.md；User Rules 需在设置中粘贴托管区块 | 适配器与 Skill 已注册，运行待验证 |
| GitHub Copilot | `~/.copilot/skills/personal-design-engine` | 无统一全局文件；项目用 `.github/copilot-instructions.md` + AGENTS.md | 未安装，适配器定义就绪 |
| ZCode | `~/.zcode/skills/personal-design-engine`（`~/.agents/skills` 为兼容别名） | 无全局托管区块 | 已注册并加载 |
| 其他 AGENTS.md / Skills 客户端 | 使用 `adapters/generic/` 的片段或 `pde sync --all` | 任意 AGENTS.md | 通用适配器 |

- 核心规则、知识、工作流只在 PDE 仓库维护一份；适配器只做发现、注册、调用。
- 所有对已有配置的写入都先备份到 `~/.pde/backups/`，并包裹在 `<!-- PDE:BEGIN … -->` / `<!-- PDE:END -->` 托管区块内，不覆盖用户原有内容。
- `pde sync` 幂等；Windows 无法建符号链接时自动回退为受版本管理的副本（`--method copy`）。
- 不会擅自安装未安装的 Agent 客户端；不会扩大权限或绕过沙箱。
- 键入 `pde uninstall --yes` 只移除 PDE 的注册项，保留引擎仓库和个人偏好。

ZCode 本会话通过 `~/.zcode/skills` 实际加载了 `personal-design-engine`。

机器级停用：在 `config/local.yaml` 写 `adapters:
  disabled: [codex]`（示例见 `config/local.example.yaml`）。被停用的客户端在 `sync`/`doctor`/`mcp` 中标记为 `disabled`，`sync` 会清理引擎自己写入的旧 Skill 链接与托管区块，不再写回。

## 目录结构

```
personal-design-engine/
├── README.md / AGENTS.md / VERSION / CHANGELOG.md / LICENSE
├── bin/pde, bin/pde.cmd          # 跨平台启动器
├── config/defaults.yaml          # 唯一默认配置（权重、门禁、视口、降级链）
├── config/local.example.yaml     # 机器本地覆盖示例
├── config/dependency-lock.json   # 全部第三方依赖：来源/版本/Commit/许可证/用途
├── skills/personal-design-engine/
│   ├── SKILL.md                  # Tier 2：核心契约 + 路由（渐进加载）
│   └── references/               # 路由、反模式速查、评分、设计方向、DESIGN.md 格式、视觉审查
├── knowledge/                    # 设计系统、产品模式、反模式治理、可访问性、字体、色彩、交互
├── preferences/                  # 个人审美：taste-profile.yaml（权威）+ personal-taste.md + 示例/决策目录
├── workflows/                    # new-project / redesign / component-design / design-review / visual-regression / design-learning
├── templates/                    # DESIGN.md / design-brief / design-tokens.json / acceptance-criteria / review-report
├── adapters/                     # codex / claude-code / gemini / cursor / opencode / copilot / generic
├── scripts/lib/                  # CLI 与引擎（config/skill/adapters/knowledge/project/visual/review）
├── tests/                        # 验收测试与 fixtures
├── docs/                         # 中文文档、调查选型、架构、证据
└── vendor/
    ├── ui-ux-pro-max/            # v2.15.0 离线设计知识检索（MIT）
    ├── awesome-design-md/        # 134 份 DESIGN.md 参考包（MIT）
    ├── design-md-spec/           # Google DESIGN.md 规范（Apache-2.0）
    ├── agentskills-spec/         # Agent Skills 规范（Apache-2.0）
    └── toolchain/                # impeccable 4.13.16 / @google/design.md 0.5.0 / playwright-core 1.66.0 / axe-core 4.14.1 / pngjs / pixelmatch
```

架构决策与选型细节见 [docs/architecture.md](docs/architecture.md)、[docs/open-source-survey.md](docs/open-source-survey.md)。

## CLI 命令

| 命令 | 作用 |
|---|---|
| `pde init [dir] [--product-type …] [--template vercel] [--force]` | 生成 `.pde/config.yaml`、`.pde/preferences.yaml`、`DESIGN.md`、决策记录；不复制全局知识库 |
| `pde doctor [--json]` | 检查 Skill 格式、核心文件、依赖锁、离线知识、Node、浏览器/axe、Impeccable、适配器 |
| `pde status [--json]` | 全局版本、当前项目识别、设计规范、已注册 Agent、偏好计数 |
| `pde list [knowledge\|refs\|skills\|workflows\|preferences\|adapters\|templates]` | 列出资产 |
| `pde sync [--adapter x,y] [--all] [--method symlink\|copy]` | 幂等注册全局 Skill + 托管区块 |
| `pde parse "<需求>" [--json]` | 判断是否 UI 任务，建议 Quick/Standard/Full 与产品类型 |
| `pde search "<query>" [--design-system] [--domain …] [--stack …] [--json]` | 本地知识检索（离线） |
| `pde review <url\|file> [--out dir] [--viewports 390x844,1440x900] [--visual-findings f.json] [--no-impeccable] [--json]` | 真实截图 + DOM 指标 + axe + Impeccable + DESIGN.md lint + 基线 diff + 评分报告 |
| `pde baseline show\|save <target>\|update <target> --approve\|save --from <dir>` | 截图基线管理（更新必须显式 `--approve`） |
| `pde learn list\|add\|confirm\|reject\|show ...` | 个人审美偏好管理 |
| `pde workflow [name]` | 输出指定工作流 |
| `pde update check\|apply --target <dir> --yes\|list` / `pde rollback [version]` | 备份、更新、医生冒烟、回滚 |
| `pde uninstall --yes [--remove-mcp]` | 清理全局注册（保留仓库与偏好） |
| `pde mcp status\|install --yes\|remove --yes` | 可选 Playwright MCP 集成（默认不装，截图不依赖 MCP） |
| `pde validate-skill [dir]` | Agent Skills 规范校验 |

## 量化验收体系（100 分制）

| 维度 | 默认权重 |
|---|---:|
| 视觉一致性 | 20 |
| 信息层级 | 15 |
| 空间与布局 | 15 |
| 交互效率 | 15 |
| 字体与排版 | 10 |
| 视觉质感 | 10 |
| 响应式及边界状态 | 10 |
| 可访问性 | 5 |

- 可在 `.pde/config.yaml` 调整权重；内置 dashboard / marketing / mobile 推荐权重。
- **三类证据严格区分**：客观自动检测（axe/溢出/标签/Impeccable/DESIGN.md lint/像素 diff）、视觉模型主观评价（必须附截图路径，否则审查器拒绝该发现）、用户确认的审美项。
- 未覆盖的视觉主观维度保持 `待视觉/人工补全`，报告透明显示评分覆盖权重（`score_coverage_weight`），不凭空打分。
- 默认 85 分为**建议质量目标**，不是客观设计认证。
- **非补偿性门禁**：critical 可访问性问题、横向溢出、严重功能回归等直接判 `fail`，总分不能抵消。
- 修复闭环默认最多 **3 轮**；截图基线只能经 `--approve` 更新；像素变化默认是信息提示而非缺陷。

## 个人审美学习

```bash
pde learn add "数据密集型工具采用紧凑密度，减少装饰性留白" \
  --category density --product-type dashboard --status confirmed --confidence high \
  --positive "Linear issue list" --negative "Admin 里的大卡片营销布局" --source "用户截图确认 2026-12-15"
pde learn list
pde learn confirm <id> --source "用户明确确认"
pde learn reject <id>
```

状态区分：`confirmed`（用户明确认可）、`inferred`（一次选择推测，绝不自动变全局规则）、`principle`（通用设计原则）。每条含适用产品类别、正反示例、来源、时间、置信度。校准指南见 [docs/taste-calibration.md](docs/taste-calibration.md)。

## 降级能力（无视觉模型 / 无 MCP / 无网络 / 无浏览器）

| 场景 | 行为 |
|---|---|
| 无网络 | 核心 Skill、知识库（含 UI UX Pro Max）、参考设计、模板、`pde review`（本地 Chrome + vendored 工具链）全部离线可用 |
| 无 MCP | 默认就不依赖 MCP；`pde review` 直接驱动本地浏览器；`pde mcp` 仅为可选增强 |
| 无 Playwright/浏览器 | `pde review` 自动降级为静态 HTML 检查（`mode: static_checks_only`），标记缺少视觉证据；可 `--executable <chrome>` 或安装 Chrome，不能把静态检查当截图通过 |
| 无视觉模型 | 只输出客观检查与证据，主观维度标 `待视觉/人工补全`，不编造分数 |
| 无 Python | UI UX Pro Max 检索降级提示，本地 Markdown 知识与其他能力仍可用 |
| PDE 不可访问 | 全局规则明确要求 Agent 告知用户并用项目现有规范降级 |

## 版本、更新、回滚、卸载

- 独立 Git 仓库，语义化版本（`VERSION`）、`CHANGELOG.md`、`config/dependency-lock.json` 锁定上游版本/Commit/许可证。
- `pde update check`：展示当前版本、变更日志摘要；默认**不自动升级**。
- `pde update apply --target <新版本目录> --yes`：备份当前 `VERSION/CHANGELOG/skills/adapters/config` 到 `~/.pde/versions/<ver>-<ts>/` → 应用 → 运行 `pde doctor` 冒烟；失败提示回滚。
- `pde rollback [version]`：恢复上一/指定备份并冒烟。
- `pde uninstall --yes`：清理所有由 PDE 管理的 Skill 链接与托管区块（保留用户内容），不删除引擎仓库和个人偏好。
- 隐私：无遥测；不上传源码/截图/偏好；共享仓库时用 `.gitignore` 隔离 `preferences/` 私人数据。

详见 [docs/operations.md](docs/operations.md)。

## 文档索引

- [开源项目调查与选型报告](docs/open-source-survey.md)
- [架构设计文档](docs/architecture.md)
- [中文安装与使用文档](docs/installation.md)
- [日常使用提示词](docs/usage-prompts.md)
- [个人审美校准指南](docs/taste-calibration.md)
- [项目接入指南](docs/project-integration.md)
- [版本更新 / 备份 / 回滚 / 卸载](docs/operations.md)
- [已知限制与路线图](docs/limitations-roadmap.md)
- [测试结果与实际证据](docs/test-report.md)

## 已知限制（摘要）

- 尚未对未安装的 Agent 客户端做运行实测，状态均标注“待验证”；
- 视觉主观评分需要具备视觉能力的模型或用户基于截图确认，CLI 只自动产出客观项并强制证据约束；
- 对照实验使用同需求、同预算的确定性手写实现 A/B 页而非两次完整 LLM 运行（详情见测试报告）。
