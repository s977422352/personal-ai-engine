# Workflow: Quality Review（独立质量审查）

用于 G5 验收或用户要求审查/验收。

## 1. 运行审查
```bash
devengine review --run-tests --ui http://localhost:5173   # 无 UI 时省略 --ui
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
- `blocked`：存在阻塞项（密钥、测试失败、PDE 门禁触发、ruff 报错）或 critical/high 问题 → **不得宣布完成**；修复后重新审查（默认最多 3 轮）。
- `pass_with_gaps`：无阻塞但存在未执行检查 → 在交付说明中列出未验证项。
- `pass`：必要证据齐全。

## 4. 记录
- `devengine gate G5 passed --evidence "<report path>" --note "..."`，或 `blocked --note "..."`。
- 把重复出现的工程教训写入 `devengine learn add`（默认项目范围；只有验证且通用才 promote 全局）。
- 未经用户明确授权，不发布到生产环境。
