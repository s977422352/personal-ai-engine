# Engine: Quality（Phase 8 Quality Assurance）

职责：独立质量审查与验收证据，确保测试失败或关键质量问题时不会错误宣布完成。

- 入口：`devengine review [--run-tests] [--ui <url|file>] [--independent]`（`scripts/lib/quality.js`）。
- 检查范围（按项目风险选择，避免过度测试）：
  - 内置离线检查：密钥正则模式、TODO/FIXME、大文件、跳过目录安全扫描。
  - 可选外部工具（仅当已安装时运行；缺失记录为 gap，不自动安装）：`ruff`（Python lint）、`semgrep`（静态分析）、`gitleaks`（密钥泄露）、`trivy`（依赖/漏洞/配置）。
  - 测试执行：`.devengine/project.yaml test_command`（`--run-tests` / `--test-command`）。
  - UI 视觉审查：委托 PDE `pde review`（真实截图 + axe-core + Impeccable + DESIGN.md lint + 评分与门禁）。
- 独立性：优先使用独立上下文/不同模型审查；同会话自审会标记 `independent_review_completed: false`，不得假装已完成独立审查。
- 结论：`blocked`（测试失败/密钥/PDE 门禁触发/ruff 问题/critical）→ 不得完成；`pass_with_gaps`（有未执行检查）；`pass`。
- 修复闭环默认最多 3 轮；记录到 `.devengine/reviews/`、`state.last_review/last_test` 与门禁 G5。
- 模板：`templates/TEST-PLAN.md`；工作流 `workflows/review.md`。
