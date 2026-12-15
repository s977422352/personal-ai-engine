# 测试结果与实际验收证据（DevEngine）

- 运行时间：2026-12-15T13:38:10.127Z · 总耗时 24.2s · **14/14 通过** · 原始结果：`tests/evidence/test-results.json`
- 环境：macOS 27.3 arm64 · Node 22.20.0 · vendored OpenSpec 2.4.1 · PDE 1.0.0 · Chrome 159（PDE 截图）

## 1. 需求场景 A–J 验收映射

| 场景 | 测试项 | 结果 | 实际验证摘要 |
|---|---|---|---|
| 场景 A：新软件想法 → 探索流程，不立即编码 | A. 新软件想法 → 进入探索流程而非立即正式编码 | ✔ pass | mode=explore, gates=G0 (go / clarify / stop decision), init phase=idea, G0=pending, no product code created |
| 场景 B：完整新项目 产品定义→设计(PDE)→架构→任务→实现→审查→验收 | B. 完整新项目：定义 → 设计(PDE) → 架构 → 任务 → 实现 → 审查 → 验收 | ✔ pass | OpenSpec change validated; tasks tracked; test passed via review; G0,G2,G3,G4,G5 passed, G6 skipped, G7 blocked; ADR + DESIGN.md + resume present |
| 场景 C：已有项目修小 Bug → Quick，不生成大量文档 | C. 已有项目修小 Bug → Quick，不强制生成大量文档 | ✔ pass | mode=quick, gates=G5 (scope + necessary verification), no PRD/ARCHITECTURE created, state+resume available |
| 场景 D：现有软件 UI 重构 → 自动路由并调用 PDE | D. 现有软件 UI 重构 → 自动路由并调用 Personal Design Engine | ✔ pass | is_ui=true, delegate_design_to_pde=true, pde verdict=needs_visual_review score=99 coverage=0.6, screenshots=3 |
| 场景 E：接管无文档历史项目 → Rescue，不默认推倒重来 | E. 接管缺少文档的历史项目 → Rescue，不默认推倒重来 | ✔ pass | classification=brownfield-undocumented, mode=rescue, existing code preserved, state initialized |
| 场景 F：开发中途切换模型 → 持久化状态准确恢复 | F. 开发中途切换模型 → 新 Agent 通过持久化状态准确恢复 | ✔ pass | restored mode=standard, phase=implementation, in_progress=1.2, completed=1.1, change=add-csv-export (1 checked/2 unchecked), G4=passed, ADRs=1, issues=1, next_action ok |
| 场景 G：开发中提出拓展想法 → 识别范围变更并记录 | G. 开发中提出新拓展想法 → 识别范围变更并记录，未授权不进入当前版本 | ✔ pass | CR-001 proposed→impact medium (UI/UX,API,security likely) not in scope until approve; rejected CR-002 closed; backlog bucket=next |
| 场景 H：测试失败/关键质量问题 → 不宣布完成 | H. 测试失败或关键质量问题 → 不宣布完成（review blocked） | ✔ pass | blocked initially (test fail + secret sk- key) exit=1; missing optional tools reported as gaps; after fix verdict=pass_with_gaps, tests passed=true, independence=false |
| 场景 I：全局系统不可用 → 按项目本地规范降级 | I. 全局系统不可用 → 按项目本地规范降级 | ✔ pass | PDE_HOME missing → pde.available=false, explicit recommendation to project DESIGN.md, no fabricated verdict; fallback UI routing via=fallback |
| 场景 J：纯算法/知识咨询 → 不加载研发流程 | J. 纯算法/普通知识咨询 → 不加载研发流程 | ✔ pass | 3 knowledge questions → skip (no phases, no ui); backend API → standard & delegate_design_to_pde=false |

## 2. 系统完整性 / 运维 / 知识边界测试

| 测试项 | 结果 | 实际验证摘要 |
|---|---|---|
| K. 系统完整性：doctor / skill 校验 / 依赖锁 / PDE 未被复制或迁移 | ✔ pass | doctor ok (9 checks), skill valid, openspec locked 2.4.1, PDE referenced externally only |
| L. 幂等同步 + 已有用户配置/PDE 区块保护 + 托管区块卸载恢复 | ✔ pass | sync×2 idempotent, path-qualified backups verified, PDE block + user prefix preserved, settings untouched, uninstall restored byte-identical original, copy fallback works |
| P2-11（稳定性套件）机器级适配器停用 adapters.disabled | ✔ pass | codex skipped+cleaned; claude/zcode/opencode installed to own dirs; doctor reports codex disabled |
| M. 更新 / 回滚 / 备份冒烟（隔离副本） | ✔ pass | refused without --yes; applied 1.0.0→1.0.1-test w/ backup+doctor; rolled back to 1.0.0 w/ smoke pass |
| N. 知识沉淀边界（project/global、verified/unverified、证据门槛、PDE 偏好分离） | ✔ pass | global verified requires evidence; default project/unverified; verify→promote global; EP-001 recorded separately from PDE taste |

## 3. 测试明细（真实输出）

### ✔ A. 新软件想法 → 进入探索流程而非立即正式编码 (1106ms)

- 结果：PASS
- 摘要：mode=explore, gates=G0 (go / clarify / stop decision), init phase=idea, G0=pending, no product code created

### ✔ B. 完整新项目：定义 → 设计(PDE) → 架构 → 任务 → 实现 → 审查 → 验收 (3187ms)

- 结果：PASS
- 摘要：OpenSpec change validated; tasks tracked; test passed via review; G0,G2,G3,G4,G5 passed, G6 skipped, G7 blocked; ADR + DESIGN.md + resume present

### ✔ C. 已有项目修小 Bug → Quick，不强制生成大量文档 (1330ms)

- 结果：PASS
- 摘要：mode=quick, gates=G5 (scope + necessary verification), no PRD/ARCHITECTURE created, state+resume available

### ✔ D. 现有软件 UI 重构 → 自动路由并调用 Personal Design Engine (4850ms)

- 结果：PASS
- 摘要：is_ui=true, delegate_design_to_pde=true, pde verdict=needs_visual_review score=99 coverage=0.6, screenshots=3

### ✔ E. 接管缺少文档的历史项目 → Rescue，不默认推倒重来 (1223ms)

- 结果：PASS
- 摘要：classification=brownfield-undocumented, mode=rescue, existing code preserved, state initialized

### ✔ F. 开发中途切换模型 → 新 Agent 通过持久化状态准确恢复 (2309ms)

- 结果：PASS
- 摘要：restored mode=standard, phase=implementation, in_progress=1.2, completed=1.1, change=add-csv-export (1 checked/2 unchecked), G4=passed, ADRs=1, issues=1, next_action ok

### ✔ G. 开发中提出新拓展想法 → 识别范围变更并记录，未授权不进入当前版本 (1975ms)

- 结果：PASS
- 摘要：CR-001 proposed→impact medium (UI/UX,API,security likely) not in scope until approve; rejected CR-002 closed; backlog bucket=next

### ✔ H. 测试失败或关键质量问题 → 不宣布完成（review blocked） (1165ms)

- 结果：PASS
- 摘要：blocked initially (test fail + secret sk- key) exit=1; missing optional tools reported as gaps; after fix verdict=pass_with_gaps, tests passed=true, independence=false

### ✔ I. 全局系统不可用 → 按项目本地规范降级 (245ms)

- 结果：PASS
- 摘要：PDE_HOME missing → pde.available=false, explicit recommendation to project DESIGN.md, no fabricated verdict; fallback UI routing via=fallback

### ✔ J. 纯算法/普通知识咨询 → 不加载研发流程 (317ms)

- 结果：PASS
- 摘要：3 knowledge questions → skip (no phases, no ui); backend API → standard & delegate_design_to_pde=false

### ✔ K. 系统完整性：doctor / skill 校验 / 依赖锁 / PDE 未被复制或迁移 (289ms)

- 结果：PASS
- 摘要：doctor ok (9 checks), skill valid, openspec locked 2.4.1, PDE referenced externally only

### ✔ L. 幂等同步 + 已有用户配置/PDE 区块保护 + 托管区块卸载恢复 (351ms)

- 结果：PASS
- 摘要：sync×2 idempotent, path-qualified backups verified, PDE block + user prefix preserved, settings untouched, uninstall restored byte-identical original, copy fallback works

### ✔ M. 更新 / 回滚 / 备份冒烟（隔离副本） (450ms)

- 结果：PASS
- 摘要：refused without --yes; applied 1.0.0→1.0.1-test w/ backup+doctor; rolled back to 1.0.0 w/ smoke pass

### ✔ N. 知识沉淀边界（project/global、verified/unverified、证据门槛、PDE 偏好分离） (338ms)

- 结果：PASS
- 摘要：global verified requires evidence; default project/unverified; verify→promote global; EP-001 recorded separately from PDE taste

## 4. 测试驱动修复的真实缺陷

1. DevEngine 路由曾因 PDE `parse` 词表不含“登录页/按钮/颜色”而漏判 UI 小修 → `detectUi` 改为 PDE 解析 ∪ 本地 UI 词表（不改 PDE）。
2. `backupFile` 仅用文件名，Codex 与 OpenCode 的 `AGENTS.md` 备份可能同名混淆 → 改为相对 HOME 的路径编码（`.codex_AGENTS.md.*` / `.config_opencode_AGENTS.md.*`）。
3. 缺少在未写入 current_change 时指定当前 change 的命令 → 增加 `devengine change use <id>`；`change new` 已存在时提示使用它。
4. `state.blind_spots` 初值为字符串导致恢复警告误报 → 清零并仅在非空数组时警告。
5. `review --run-tests` 未回退读取 `package.json scripts.test`，导致配置了 test 脚本的项目被误报未运行测试 → 增加 `--test-command` > `project.yaml test_command` > `package.json scripts.test` 解析与 source 记录。

## 5. 逐项验收限制（诚实说明）

- 场景 B 的 UI 设计以“初始化时引用 PDE DESIGN.md 模板 + 仓库内 PDE 可用性检查”验证；真实带截图的 PDE 视觉审查在场景 D 通过 `devengine review --ui` 实际运行（verdict=needs_visual_review, score=99, coverage=0.6, 3 张截图）。
- 场景 F 的“切换模型”以全新进程/不同工作目录调用 `devengine resume --json` 模拟，验证的是持久化文件恢复能力；未在两个真实不同模型会话间实测上下文接续（路线图 P1）。
- 跨客户端运行态：仅 ZCode 会话实际加载了 DevEngine Skill；Claude Code/Cursor/OpenCode 仅完成文件/链接/托管区块级验证；**本机已通过 `config/local.yaml` 的 `adapters.disabled: [codex]` 停用 Codex 适配器**，`devengine sync`/`pde sync` 不再向 Codex 写入并已清理既有托管区块与 `~/.agents/skills` 链接（Codex prompt 实测 0 引用）；Gemini/Copilot 未安装。
- 可选安全工具（ruff/semgrep/gitleaks/trivy）本机未安装，测试验证的是“缺失被报告为 gaps 且不当作 pass”；未实测这些外部工具的解析输出。
- 真实机器上未执行 `devengine uninstall --yes`（以保护已生效注册）；卸载/幂等/恢复在隔离 HOME 副本中完整验证（测试 L）。

