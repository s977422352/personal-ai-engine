# Personal AI Engine

面向个人开发者的 AI 辅助工程体系，由两个独立可用的子系统组成，统一收纳在本仓库：

| 子系统 | 目录 | 作用 | 文档 |
|---|---|---|---|
| **PDE — Personal Design Engine** | [`personal-design-engine/`](personal-design-engine/) | 统一 UI/UX 设计子系统：个人审美偏好库、设计知识库、Quick/Standard/Full 设计工作流、真实截图 + axe + Impeccable + 评分验收 | [README](personal-design-engine/README.md) |
| **DevEngine — Personal Development Engine** | [`personal-development-engine/`](personal-development-engine/) | 上层 AI 研发工程体系：模式路由（Explore/Quick/Standard/Full/Rescue）、OpenSpec 规范驱动、范围控制、阶段门禁 G0–G7、跨模型持久化交接、质量编排、经验沉淀 | [README](personal-development-engine/README.md) |

## 关系

- DevEngine 是上层研发流程系统；**PDE 是其独立 UI/UX 设计子系统**，通过 `personal-development-engine/engines/design/adapter.yaml` + `scripts/lib/pde.js` 引用，**不复制** PDE 的设计知识库与审美档案。
- 两个子系统都可以**独立安装与独立调用**：`pde` 命令负责设计；`devengine` 命令负责研发流程，并在 UI 任务中自动路由到 PDE。
- 任一客户端中，当任务涉及 UI/UX 时加载 `personal-design-engine` Skill；涉及软件研发流程时加载 `personal-development-engine` Skill（见各子目录的 `README.md` / `skills/*/SKILL.md`）。

## 快速开始

```bash
git clone git@github.com:s977422352/personal-ai-engine.git
cd personal-ai-engine

# 1) 可复现安装锁定依赖（统一入口 pai；也支持分别 npm ci）
node bin/pai.js install

# 2) 状态与自检
node bin/pai.js status
node bin/pai.js doctor

# 3) 注册全局 Agent Skill / 全局规则（幂等，写入前自动备份；不会覆盖非托管目录）
node bin/pai.js sync

# 4) 独立调用任一子系统
node personal-design-engine/scripts/lib/cli.js parse "美化这个登录页面" --json
node personal-development-engine/scripts/lib/cli.js route "我有个新想法，先评估可行性" --json
```

统一管理入口 `pai`：`status | doctor | install | sync | update --yes [--pull] | uninstall --yes`；子系统解析顺序：环境变量（`PDE_HOME`/`DEVENGINE_HOME`）→ monorepo 同级目录 → `$HOME` 独立安装。

默认安装位置与路径约定：`PDE_HOME=~/personal-design-engine`、`DEVENGINE_HOME=~/personal-development-engine`；从本仓库克隆后如需与默认路径一致，可将子目录移动/软链到 `~/personal-design-engine` 与 `~/personal-development-engine`。

## 目录

```
personal-ai-engine/
├── README.md                          # 本文件
├── bin/pai, bin/pai.js                # monorepo 统一管理入口（安装/状态/健康/同步/升级/卸载）
├── .github/workflows/ci.yml           # macOS / Ubuntu / Windows × Node 22.20 测试矩阵
├── personal-design-engine/            # PDE v1.1.1：设计子系统（Skill、知识库、校准样本、工作流、模板、vendor 工具链）
└── personal-development-engine/       # DevEngine v1.1.2：研发流程（Skill、工作流、策略、模板、引擎层、OpenSpec、A/B 框架）
```


## 机器级适配器控制

各子系统支持在 git-ignored 的 `config/local.yaml` 中设置 `adapters.disabled: [codex]`，机器级停用指定 Agent 客户端：

- `pai sync` / 子系统 `sync` 跳过被停用的客户端，并清理此前由引擎写入的 Skill 链接与托管区块；
- `doctor`/`status` 将被停用适配器标为 `disabled`；
- 其他客户端不受影响；OpenCode（`~/.config/opencode/skills`）与 ZCode（`~/.zcode/skills`）使用各自目录，不再共享 `~/.agents/skills`。

## 稳定性契约（v1.1.2）

- `devengine review` 统一检查状态 `pass | fail | incomplete | not_applicable | error`；仅全部必需检查通过才 `pass`（退出码 0）。PDE 不可用/解析失败/`needs_visual_review`/覆盖率不足/必需工具跳过/超时/测试未执行均不得通过。UI 审查必需性按 `ui_scope` 配置/变更范围/UI 文件自动判断（未传 `--ui` 不再默认 not_applicable）。
- `devengine gate G5 passed` 需有效审查报告 JSON 且与当前代码/需求范围/质量策略三联快照一致；`--visual-findings` 透传或 `--import-pde-report` 可完成 PDE 视觉验收闭环。`G6 passed` 需完整发布清单且 G5 已通过/豁免；`resume`/`gate` 每次重验发布清单存在性与 sha256。人工豁免绑定适用代码与需求范围，范围变化自动失效。
- `devengine state check [--fix]` 校验 OpenSpec ↔ state ↔ handoff ↔ AGENTS 一致性；`state repair` 备份重建损坏状态；并发写入有文件锁。
- `pde` 私人审美数据存放于 `${PDE_STATE_DIR:-~/.pde}/preferences/`，不在公开仓库；公开仓库仅含中性校准样本 `preferences/calibration/`。
- 详见 `personal-development-engine/docs/closure-review-report.md`（v1.1.1）、`docs/stability-review-report.md`（v1.1.0）、`docs/ab-experiment.md`。

## 第三方与许可证

- 本仓库两个子系统的自有代码/文档默认 MIT（详见各子目录 `LICENSE`）。
- 第三方组件保持各自许可证（全部固定版本/Commit 并记录于各子目录 `config/dependency-lock.json`）：
  - PDE vendored：UI UX Pro Max v2.15.0 (MIT)、impeccable 4.13.16 (Apache-2.0)、`@google/design.md` 0.5.0 (Apache-2.0)、awesome-design-md 134 参考包 (MIT)、playwright-core 1.66.0 (Apache-2.0)、axe-core 4.14.1 (MPL-2.0)、pngjs (MIT)、pixelmatch (ISC)、Agent Skills spec (Apache-2.0)。
  - DevEngine vendored：`@fission-ai/openspec` 2.4.1 (MIT，遥测已在适配器强制关闭)。
- 开源调查、选型与许可证核查见各子系统的 `docs/open-source-survey.md`。

## 隐私说明

- 本仓库为公开仓库：已移除本机个人路径/用户名，仅保留通用设计原则（`personal-design-engine/preferences/` 中的 2 条 `principle`，无个人确认偏好）。
- 无遥测、不自动上传项目源码/截图/偏好；个人偏好与项目数据应留在本机或私有仓库。
