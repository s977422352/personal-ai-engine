# DevEngine 架构设计文档

## 1. 目标与边界
- 上层 **DevEngine** 负责软件研发生命周期：模式路由、规范驱动开发（OpenSpec）、范围控制、阶段门禁、状态与跨模型交接、质量编排、发布策略、经验沉淀。
- 下层 **PDE（Personal Design Engine）** 是独立 UI/UX 设计子系统，保持原样并通过适配器引用（`engines/design/adapter.yaml` + `scripts/lib/pde.js`）。**不复制设计知识/审美，不迁移 PDE 注册**。
- 轻量、离线核心、无长期服务、不绑定模型供应商；所有关键操作由 CLI 完成，Agent Skills/Markdown 只承载规则与渐进上下文。

## 2. 总体架构
```
Agent 客户端（Claude Code / Codex / Cursor / OpenCode / Gemini / Copilot / ZCode）
  ├─ Skill 发现: ~/.claude/skills/…, ~/.config/opencode/skills/…, ~/.zcode/skills/…, ~/.cursor/skills/…, ~/.agents/skills/…（可停用）
  │                (PDE skill 链接并存，互不触碰；Codex 本机通过 adapters.disabled 停用)
  ├─ 全局托管区块: DEVENGINE:BEGIN/END in ~/.claude/CLAUDE.md, ~/.config/opencode/AGENTS.md
  │                (PDE:BEGIN/END 区块保持逐字节不变)
  ▼ Tier 1
skills/personal-development-engine/SKILL.md (全局规则 + 模式路由 + 单源真相表)
  ├─ workflows/ (explore|quick|standard|full|rescue|review|release|scope-change|handoff)
  ├─ policies/  (工程纪律 15 条 | 安全与发布 | 知识隐私 | Agent 上下文)
  ├─ templates/ (IDEA, RESEARCH, USER-FLOWS, ARCHITECTURE, ROADMAP, RELEASE-CHECKLIST, RETROSPECTIVE, ADR, TEST-PLAN, change-brief)
  ├─ engines/   (product, specification, design→PDE adapter, architecture, development, quality, release, knowledge 的职责文档)
  ▼ Tier 4（按需执行）
bin/devengine → scripts/lib/cli.js
  ├─ router.js    模式路由 explore|quick|standard|full|rescue|skip；UI 委派（PDE parse ∪ 兜底词表）
  ├─ pde.js       PDE 适配器：可用性检测、调用 pde parse/search/review/status；PDE 不可用降级
  ├─ openspec.js  OpenSpec 薄适配（强制 OPENSPEC_TELEMETRY=0；只调用 CLI，不重写解析/校验/归档）
  ├─ scanner.js   项目扫描（技术栈/文档/OpenSpec/代码/测试/PDE 状态）与项目分类
  ├─ scope.js     需求池 5 桶 + 变更请求 10 维度影响分析 + 审批 + DoD
  ├─ handoff.js   state.yaml / handoff.yaml / AGENTS.md 快照；门禁 G0–G7；阶段/任务/问题；过期检测
  ├─ quality.js   质量编排：内置密钥/TODO 检查 + 可选本地安全工具 + 测试执行 + PDE 视觉审查委托 + 独立性声明
  ├─ knowledge.js 经验库 project/global × verified/unverified + 证据门槛 + 工程偏好
  ├─ adapters.js  客户端发现、托管区块、路径限定备份、幂等安装/卸载
  └─ config.js / util.js
  ▼
vendor/tools/   @fission-ai/openspec 2.4.1 (MIT, 精确锁定, package-lock) — 唯一规范后端
~/personal-design-engine/  PDE v1.0.0（独立子系统：设计知识/审美/工作流/视觉审查）
~/.devengine/   机器状态（adapters.json / backups/ / versions/）
```

## 3. 关键架构决策

| 决策 | 选择 | 理由 |
|---|---|---|
| 规范后端 | **OpenSpec 2.4.1 vendored + 薄适配** | 轻量、brownfield-first、JSON 契约、Node 原生、支持 30+ Agent；避免与 Spec Kit 两套规范并存 |
| 不安装 Superpowers/BMAD | 仅吸收方法原则到工作流/模板 | 完整 Skill 体系会自动触发并争抢路由；多角色/安装器过重；防止上下文污染与指令冲突 |
| 状态单源 | `.devengine/state.yaml`（项目状态）+ OpenSpec（需求/任务）+ handoff.yaml（生成快照） | 避免多文件描述同一状态产生冲突；Agent 恢复只读 `devengine resume --json` |
| 模式路由 | 5 模式 + skip；用户 `--mode` 覆盖；UI 委派 PDE | 禁止对所有任务强制完整 SDLC；非 UI/知识问答不加载流程 |
| PDE 集成 | 外部适配器 + CLI 调用，不复制知识/审美 | PDE 独立可调用；项目 `DESIGN.md` 优先；PDE 缺失显式降级 |
| 门禁 | G0–G7 存于 state，支持 passed/blocked/pending/skipped；非瀑布 | 阶段可并行/重叠；阻塞必记录；只有重大方向/范围/不可逆/生产/权限需用户确认 |
| 范围控制 | 5 桶需求池 + CR 影响分析（10 维度）+ approve 才进入当前版本 | 防止“想法→直接开发”和无限扩张拖延交付；DoD 明确 |
| 质量审查 | 内置离线检查 + 可选已安装工具 + 测试执行 + PDE 视觉委托；独立性显式 | 缺失工具报 gap 不算通过；测试失败/PDE 门禁/密钥→blocked；不伪造结果 |
| 经验库 | scope×status 矩阵；global verified 强制证据；与 PDE 审美分离 | 防止未验证猜测或敏感项目信息进入全局知识 |
| 跨平台 | Node sh 启动器 + `.cmd`；Windows copy 回退 | 与 PDE 一致；不依赖全局 npm 安装 |
| 备份命名 | 相对 HOME 的完整路径编码 | 修复同名 `AGENTS.md`（Codex vs OpenCode）备份歧义 |
| OpenSpec 项目级 skills | 默认 `--tools none` | 避免与 DevEngine Skill 争抢自动触发；CLI 通过 `devengine change` 调用；用户可自行启用 |

## 4. 数据流

### 4.1 新想法 → 探索
`devengine route` → mode=explore → `devengine init --mode explore`（.devengine/ + openspec + 文档目录，无产品代码）→ 记录 IDEA/RESEARCH（docs/product）→ 隔离 PoC → `devengine gate G0 passed|blocked --evidence` → 用户决定 continue/adjust/pause/stop。

### 4.2 Standard/Full 新功能
`devengine change new <id>`（OpenSpec 创建 changes/<id>/）→ 写 proposal.md + specs delta + 可选 design.md + tasks.md → `devengine change validate` → 需要时 `devengine adr new`、Enter PDE（`devengine review --ui` 调用 `pde review`；PDE 产出 DESIGN.md/截图/评分）→ `devengine gate G1/G3/G4` → 实现并 `devengine task` 更新 → `devengine review --run-tests [--ui]`（内置+工具+测试+PDE；独立性）→ `devengine gate G5` → 发布清单（G6，需授权）→ 反馈复盘（G7）→ `devengine learn add/verify/promote`。

### 4.3 跨模型交接
每个检查点：`devengine phase/task/gate/scope/issue` 更新 state.yaml；`devengine resume` 生成 handoff.yaml + `AGENTS.md` 托管快照。新 Agent：读 Skill（Tier1）→ `devengine resume --json`（Tier2/3 摘要 + warnings + next_action）→ 按需读 Tier4/5（相关代码、架构、change design、ADR/历史）。

## 5. 渐进式加载与体积
| Tier | 内容 | 何时加载 |
|---|---|---|
| 1 | SKILL.md（约 7KB） | 始终由客户端加载 |
| 2 | `.devengine/project.yaml`、`handoff.yaml`、README | 会话开始 `resume` |
| 3 | `state.yaml` 当前阶段/in_progress/next、`openspec/changes/<id>/tasks.md` | 当前任务 |
| 4 | 相关源码、`docs/architecture/ARCHITECTURE.md`、change design.md、`DESIGN.md` | 按需 |
| 5 | ADR、archived changes、BACKLOG/历史 | 仅在需要时 |

不默认加载：整个 OpenSpec 仓库、PDE 知识库、所有历史文档。

## 6. 安全与隔离
- 无遥测（OpenSpec 强制关闭；DevEngine 自身无遥测/无外发上传）。
- 未经授权不发布/部署/推送远程/产生费用/修改生产数据/扩大权限。
- 密钥扫描内置 + 可选工具；密钥发现视为阻塞。
- 更新/卸载/发布/基线更新等破坏或对外动作需显式 `--yes`/授权；同步前备份；托管区块隔离 PDE 与 DevEngine；卸载只移除本引擎托管项。
- 知识库禁止写入源码/密钥/生产数据；默认 project/unverified。
