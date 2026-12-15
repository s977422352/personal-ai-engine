# Workflow: Quality Review（独立质量审查）

用于 G5 验收或用户要求审查/验收。

## 1. 运行审查
```bash
devengine review --run-tests --ui http://localhost:5173   # 无 UI 时省略 --ui；可用 --required-tools、--skip-tool、--independent
```
- 内置：密钥模式扫描、TODO/FIXME 统计、大文件、跳过目录。
- 外部工具：仅当本机已安装 ruff / semgrep / gitleaks / trivy 时运行；缺失记录为 **gap（未验证）**，不是通过。
- 测试：运行 `.devengine/project.yaml` 中的 `test_command`（或 `--test-command`）；失败即阻塞。
- UI：委托 `pde review`（真实截图 + axe + Impeccable + DESIGN.md lint + 评分/门禁），结果列入 `pde` 与 G5 证据。
- 报告保存 `.devengine/reviews/run-*.json`，并更新 `state.last_review/last_test`。

## 2. 独立性
- 实现者与审查者尽可能分离：新会话/子 Agent/不同模型。使用 `--independent` 明确声明独立执行。
- 同会话自审时报告会标记 `UNVERIFIED INDEPENDENCE`；**不得假装已完成独立审查**。

## 3. 结论门槛
- 统一状态：每个检查 `pass | fail | incomplete | not_applicable | error`；总体 `fail`（有 fail）> `error`（有 error）> `incomplete`（必需检查未完成/缺失/跳过/覆盖不足）> `pass`（全部必需检查通过）。
- PDE 不可用、PDE 输出不可解析、PDE verdict 为 `fail`/`needs_work`/`needs_visual_review`、覆盖率低于 `quality.pde.min_coverage`（默认 1.0）、必需测试未跑、必需工具缺失或被跳过、工具超时 —— 全部 **不得判 pass**。
- 未安装的可选工具记为 `not_applicable`（非阻塞）；项目可用 `.devengine/project.yaml quality.required_tools` 指定必需工具。
- 只有 `pass` 退出码为 0；其他一律非零。报告记录 `code_snapshot`（commit/分支/未提交指纹），代码变更后旧证据自动失效。

## 4. 记录
- `devengine gate G5 passed --evidence <report.json>`（必须指向有效审查报告且与当前代码快照一致；省略 --evidence 时回退使用 state.last_review.report；自由文本证据被拒绝），或 `blocked --note "..."`；人工豁免用 `devengine gate G5 waived --authorized-by .. --reason .. --risk .. --scope .. --expires YYYY-MM-DD`（状态 `waived`，不是 passed）。
- 把重复出现的工程教训写入 `devengine learn add`（默认项目范围；只有验证且通用才 promote 全局）。
- 未经用户明确授权，不发布到生产环境。
