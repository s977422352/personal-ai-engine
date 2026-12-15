<!-- PDE:BEGIN project snippet -->
## 本项目的设计约束（PDE）

- 设计规范以仓库内 `DESIGN.md` 为唯一权威来源；若存在 `.pde/config.yaml`，其中记录了产品类型、技术栈、审查模式与运行命令。
- 涉及 UI/UX 的任务请加载全局 `personal-design-engine` Skill，并遵守 `DESIGN.md` 优先于全局默认风格。
- 修改 UI 后运行 `pde review <url|file>`（或项目已有测试命令）并保存截图证据到 `.pde/reviews/`；基线位于 `.pde/screenshots/baseline/`，未经确认不得更新基线。
- 验收标准见 `.pde/acceptance-criteria.md`（如存在）。不得因视觉修改破坏现有业务逻辑与接口契约。
<!-- PDE:END -->
