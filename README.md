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

# 1) 安装依赖（两个子系统各自 vendored 工具链）
(cd personal-design-engine/vendor/toolchain && npm install --ignore-scripts --no-audit --no-fund)
(cd personal-development-engine/vendor/tools && npm install --ignore-scripts --no-audit --no-fund)

# 2) 自检
personal-design-engine/bin/pde --version && personal-design-engine/bin/pde doctor
personal-development-engine/bin/devengine --version && personal-development-engine/bin/devengine doctor

# 3) 注册全局 Agent Skill / 全局规则（幂等，写入前自动备份）
personal-design-engine/bin/pde sync
personal-development-engine/bin/devengine sync

# 4) 使用
pde parse "美化这个登录页面" --json
devengine route "我有个新想法，先评估可行性" --json
```

默认安装位置与路径约定：`PDE_HOME=~/personal-design-engine`、`DEVENGINE_HOME=~/personal-development-engine`；从本仓库克隆后如需与默认路径一致，可将子目录移动/软链到 `~/personal-design-engine` 与 `~/personal-development-engine`。

## 目录

```
personal-ai-engine/
├── README.md                          # 本文件
├── personal-design-engine/            # PDE：设计子系统（Skill、知识库、偏好、工作流、模板、vendor 工具链）
└── personal-development-engine/       # DevEngine：研发流程（Skill、工作流、策略、模板、引擎层、vendor OpenSpec）
```

## 第三方与许可证

- 本仓库两个子系统的自有代码/文档默认 MIT（详见各子目录 `LICENSE`）。
- 第三方组件保持各自许可证（全部固定版本/Commit 并记录于各子目录 `config/dependency-lock.json`）：
  - PDE vendored：UI UX Pro Max v2.15.0 (MIT)、impeccable 4.13.16 (Apache-2.0)、`@google/design.md` 0.5.0 (Apache-2.0)、awesome-design-md 134 参考包 (MIT)、playwright-core 1.66.0 (Apache-2.0)、axe-core 4.14.1 (MPL-2.0)、pngjs (MIT)、pixelmatch (ISC)、Agent Skills spec (Apache-2.0)。
  - DevEngine vendored：`@fission-ai/openspec` 2.4.1 (MIT，遥测已在适配器强制关闭)。
- 开源调查、选型与许可证核查见各子系统的 `docs/open-source-survey.md`。

## 隐私说明

- 本仓库为公开仓库：已移除本机个人路径/用户名，仅保留通用设计原则（`personal-design-engine/preferences/` 中的 2 条 `principle`，无个人确认偏好）。
- 无遥测、不自动上传项目源码/截图/偏好；个人偏好与项目数据应留在本机或私有仓库。
