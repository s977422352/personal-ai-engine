<!-- DEVENGINE:PROJECT:BEGIN -->
## 本项目的研发约定（DevEngine）

- 研发状态：`.devengine/state.yaml`；交接摘要：`.devengine/handoff.yaml` 与下方自动快照；项目配置：`.devengine/project.yaml`。
- 需求与变更规范：`openspec/`（OpenSpec 管理；用 `devengine change status` / `devengine change validate` 查看）。
- UI/UX 任务：加载全局 `personal-design-engine`（PDE）Skill；项目设计规范以 `DESIGN.md` 为准。
- 开始/恢复工作前：运行 `devengine resume --json`；按当前模式与阶段推进，不擅自扩大范围；新想法写入 `devengine scope add`，变更走 `devengine scope change add`。
- 完成前：运行 `devengine review --run-tests`（UI 任务加 `--ui <url|file>`）；未通过必要检查不得宣布完成。
<!-- DEVENGINE:PROJECT:END -->
