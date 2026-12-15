# 测试结果与实际运行证据

- 测试时间：2026-12-15T13:37:35.472Z · 耗时 24.4s · **15/15 通过** · 原始结果：`tests/evidence/test-results.json`
- 环境：macOS 27.3 arm64 · Node 22.20.0 · Python 3.13.2 · Chrome 159.0.8154.59 · vendored playwright-core 1.66.0 / axe-core 4.14.1 / Impeccable 4.13.16 / design.md 0.5.0

## 1. 验收要求 → 测试映射

| # | 验收要求 | 测试项 | 结果 | 证据摘要 |
|---|---|---|---|---|
| 1 | 全局 Skill 格式验证 | 1 | ✔ pass | valid, description=762/1024 chars, body=ok |
| 2 | 已安装 Agent 的全局发现验证 | 2 | ✔ pass | discovered at ~/.claude, ~/.zcode, ~/.config/opencode, ~/.cursor; Codex disabled via adapters.disabled; detected clients: claude-code, codex, cursor, opencode, zcode |
| 3 | MCP 或浏览器截图能力验证 | 3 | ✔ pass | good=needs_visual_review/100(0.6), bad=fail/46 gates=critical-accessibility+horizontal-overflow |
| 4 | 不同项目路径下的调用测试 | 4 | ✔ pass | proj-react (react stack), proj-pywebview detected PyWebView, nested cwd → proj-react |
| 5 | 非 UI 任务不触发完整工作流 | 5 | ✔ pass | 3 non-UI → skip; UI → standard; whole redesign → full; mixed → warning |
| 6 | 项目级规范覆盖全局默认规范 | 6 | ✔ pass | project weights 50/50 override applied to review; DESIGN.md linted; global defaults untouched |
| 7 | 重复安装幂等性测试 | 7/8/12 | ✔ pass | sync×2 idempotent, backup verified, user content & settings preserved, uninstall restored, copy fallback (Windows) works |
| 8 | 配置文件备份与恢复测试 | 7/8/12、11 | ✔ pass | 备份逐字节等于原文；uninstall 还原；update apply 备份并 rollback 恢复 1.0.0 |
| 9 | 第三方依赖版本锁定验证 | 9 | ✔ pass | 10 locked deps; 6 npm versions exact-match; 134 design refs; package-lock present |
| 10 | 无视觉模型、无 MCP、无网络时的降级测试 | 10 | ✔ pass | no-browser → static_checks_only; offline local → playwright_core; no-python → degraded search; MCP optional; evidence-less visual finding rejected |
| 11 | 更新与回滚机制测试 | 11 | ✔ pass | refuses without --yes; apply 1.0.0→1.0.1-test with backup+doctor smoke; rollback restores 1.0.0; check is non-mutating |
| 12 | 已有用户配置未被破坏的验证 | 7/8/12 | ✔ pass | sync×2 idempotent, backup verified, user content & settings preserved, uninstall restored, copy fallback (Windows) works |
| 额外 | 个人审美偏好管理 | 13 | ✔ pass | 2 preferences persisted (yaml+md); confirmed/inferred/archived lifecycle; product-type scoping works |
| 额外 | 离线设计知识检索 | 14 | ✔ pass | design-system ok (4093 chars), domain/ux ok, refs=5, local hits=5 |
| 额外 | 截图基线与视觉回归 | 15 | ✔ pass | baseline saved 3 viewports; unapproved update refused; identical review diff=identical; --approve works |
| 额外 | 隐私与隔离静态检查 | 16 | ✔ pass | no telemetry code, no outbound upload, per-run browser context, privacy flags false |
| 额外 | 机器级适配器停用 adapters.disabled | 17 | ✔ pass | codex skipped+cleaned (block/link removed), no ~/.agents/skills write-back; claude/zcode/opencode use their own dirs; doctor reports codex disabled |

## 2. 测试明细（真实输出）

### ✔ 1. 全局 Skill 格式验证（Agent Skills 规范） (187ms)

- 结果：PASS
- 摘要：valid, description=762/1024 chars, body=ok

### ✔ 2. 已安装 Agent 的全局发现验证 (289ms)

- 结果：PASS
- 摘要：discovered at ~/.claude, ~/.zcode, ~/.config/opencode, ~/.cursor; Codex disabled via adapters.disabled; detected clients: claude-code, codex, cursor, opencode, zcode

### ✔ 3. 浏览器截图能力验证（Playwright core + Chrome + axe + Impeccable） (7001ms)

- 结果：PASS
- 摘要：good=needs_visual_review/100(0.6), bad=fail/46 gates=critical-accessibility+horizontal-overflow

### ✔ 4. 不同项目路径下的调用测试（React 项目 + Python 桌面 WebView 项目 + 子目录调用） (2834ms)

- 结果：PASS
- 摘要：proj-react (react stack), proj-pywebview detected PyWebView, nested cwd → proj-react

### ✔ 5. 非 UI 任务不触发完整工作流 (186ms)

- 结果：PASS
- 摘要：3 non-UI → skip; UI → standard; whole redesign → full; mixed → warning

### ✔ 6. 项目级规范覆盖全局默认规范 (2593ms)

- 结果：PASS
- 摘要：project weights 50/50 override applied to review; DESIGN.md linted; global defaults untouched

### ✔ 7/8/12. 重复安装幂等性 + 配置备份恢复 + 已有用户配置未被破坏 (501ms)

- 结果：PASS
- 摘要：sync×2 idempotent, backup verified, user content & settings preserved, uninstall restored, copy fallback (Windows) works

### ✔ 9. 第三方依赖版本锁定验证 (2ms)

- 结果：PASS
- 摘要：10 locked deps; 6 npm versions exact-match; 134 design refs; package-lock present

### ✔ 10. 无视觉模型、无 MCP、无网络、无浏览器时的降级测试 (6524ms)

- 结果：PASS
- 摘要：no-browser → static_checks_only; offline local → playwright_core; no-python → degraded search; MCP optional; evidence-less visual finding rejected

### ✔ 11. 更新与回滚机制测试（备份 + 冒烟 + 失败保护） (1073ms)

- 结果：PASS
- 摘要：refuses without --yes; apply 1.0.0→1.0.1-test with backup+doctor smoke; rollback restores 1.0.0; check is non-mutating

### ✔ 13. 个人审美偏好管理（confirmed / inferred / principle、作用域与持久化） (579ms)

- 结果：PASS
- 摘要：2 preferences persisted (yaml+md); confirmed/inferred/archived lifecycle; product-type scoping works

### ✔ 14. 离线设计知识检索（UI UX Pro Max + 参考规范 + 本地知识库） (548ms)

- 结果：PASS
- 摘要：design-system ok (4093 chars), domain/ux ok, refs=5, local hits=5

### ✔ 15. 截图基线与视觉回归（更新需显式 --approve） (11851ms)

- 结果：PASS
- 摘要：baseline saved 3 viewports; unapproved update refused; identical review diff=identical; --approve works

### ✔ 16. 隐私与隔离静态检查（无遥测/不上传/独立浏览器上下文/不覆盖用户配置） (5ms)

- 结果：PASS
- 摘要：no telemetry code, no outbound upload, per-run browser context, privacy flags false

### ✔ 17. adapters.disabled 机器级停用：sync 跳过并清理 codex，不写回共享 ~/.agents/skills (…)

- 结果：PASS
- 摘要：codex skipped+cleaned (block/link removed), no ~/.agents/skills write-back; claude/zcode/opencode use their own dirs; doctor reports codex disabled

## 3. 对照实验证据（同一需求：Sprint 任务看板）

| 指标 | 普通 AI 生成（基线） | PDE 设计工作流产出 |
|---|---:|---:|
| Verdict | fail | needs_visual_review |
| 总分（覆盖 60%） | 50（部分评分） | 100（部分评分） |
| 门禁 | critical-accessibility, horizontal-overflow | 无 |
| critical/high/medium/low | 6/5/29/5 | 0/0/0/0 |
| axe 违规节点总数 | 43 | 0 |
| Impeccable 反模式命中 | 15 | 0 |
| 最大横向溢出 | 42 px | 0 px |
| 截图 | 3 张（390/768/1440） | 3 张（390/768/1440） |
| 源文件字节 | 4673 | 9210 |
| Token 消耗 | N/A（未调用 LLM） | N/A（未调用 LLM） |

- 详细汇总：`docs/evidence/experiment/summary.md` / `summary.json`
- 实际截图：`docs/evidence/experiment/baseline/{mobile-390,tablet-768,desktop-1440}.png`、`docs/evidence/experiment/pde/{...}.png`
- 完整报告：上述两目录的 `report.md` / `report.json`
- 已人工查看两张 `desktop.png` 截图确认：基线为紫蓝渐变 + 玻璃拟态大圆角卡片 + emoji 图标 + 低对比文字；PDE 版为中性表面 + 左侧导航 + KPI 摘要 + 可访问表单单据表格，视觉与报告一致。
- **诚实说明**：两个页面为确定性手写 HTML 对照，未运行两次完整 LLM 会话；Token 消耗不可计量。真正的同模型/同预算 Token 对照与跨客户端运行实测列为后续 P1（见 `docs/limitations-roadmap.md`）。

## 4. 已发现并修复的真实缺陷（测试驱动）

1. `review.js` 变量重复声明 `target` → 重命名 `qualityTarget`。
2. `adapter.yaml` 中未加引号的 `${HOME}` 路径导致 YAML 解析失败、sync 跳过全部适配器 → 引号包裹。
3. `browser.version().catch` 误用导致 `pde review` 挂起与 Chrome 进程泄漏 → 修复并统一 `try/finally` 关闭。
4. 评分读取错误字段 `f.check`（实际为 `f.id`）导致恶劣页面 100 分 → 重写按 id 去重、严重度扣分与主观维度 null 逻辑。
5. 正常页面在仅覆盖 60% 权重时输出 `pass · 100/100` → 新增 `needs_visual_review`、`partial_score` 与报告提示。
6. 本地 HTTP 404 错误页被当作目标评分 98 → 记录 `http_status` 并对非 2xx 输出 high 级 `http-error-status`；过滤 favicon 404 噪音。
7. `pde uninstall` 调用不存在的 `u.unlinkSync` → `u.removePath`；截图对比中缺少 `u.ensureDir` → 修正；pixelmatch v8 为 ESM-only → 支持动态 import。
8. 降级模式下缺少明确的 `no-visual-evidence` 发现 → 修正判断条件，使无截图时一定提示。
9. 测试项偏好用例受真实偏好存储污染 → 测试副本初始化空 store 隔离（并暴露 `PDE_HOME` 覆盖不完整的问题：偏好路径实际由仓库位置决定，已由复制仓库副本规避）。

