# 第二轮独立源码审查 — 质量闭环修复报告（v1.1.1）

- 日期：2026-12-15
- 基线：GitHub 提交 `a6ef272`（v1.1.0）+ 第一轮三平台 CI 通过（run 49514134785）
- 本轮结果：DevEngine **v1.1.1**；PDE 未改动（v1.1.0 保持）
- 回归证据：稳定性测试 `28/28` 通过（扩展自第一轮 21 项）；DevEngine 验收 `14/14`；PDE 验收 `14/14`

## 1. 逐项复核（问题在 a6ef272 中均真实存在）

| 项 | 复核结论（修复前） | 修复 | 负向测试（修复前 → 修复后） |
|---|---|---|---|
| P0-1 UI 审查遗漏 | `quality.js` 仅在传入 `--ui` 时评估视觉审查，否则无条件 `pde_visual=not_applicable, required:false`，不会看项目配置/变更范围/UI 文件 | 新增 `determineUiReviewNeed`/`detectUiSignals`：`ui_scope` 配置(required/auto/not_applicable)、`--no-ui`、`--ui-scope`、当前 change/版本范围 UI 关键词、UI 源文件(.html/.css/.vue/.svelte、UI 路径、JSX/TSX/CSS-in-JS 标记)；需要 UI 审查但未提供 `--ui`/`--import-pde-report` → `pde_visual=incomplete` | P0-1g: 修复前失败(not_applicable) → 通过 |
| P0-2 视觉验收闭环 | `devengine review` 无 `visual-findings` 透传（PDE `--visual-findings` 无法使用），也不支持导入 PDE 报告；`needs_visual_review`(覆盖率 0.6) 永远是 incomplete，没有正常过 G5 的路径 | `pde.js` 透传参数；`runQuality` 支持 `--visual-findings <json>` 传给 PDE（PDE 完成主观项 → verdict=pass），支持 `--import-pde-report <report.json>` 经 `validatePdeReport` 校验后使用；报告记录 `pde_source` 与 `visual_findings_path` | P0-1h: 修复前失败(incomplete 0.6 无法完成) → 通过(incomplete→visual-findings→pass→G5)；P0-1i: 修复前失败(import 不支持) → 通过(真实 PDE 报告导入→G5；篡改覆盖率/过期报告被拒) |
| P0-3 validateReviewEvidence 强化 | 仅检查 status===pass、时间、项目根目录、code snapshot；伪造 `status:pass` 但内含 incomplete 检查、缺必备检查、缺 tests 执行证据、pde 门禁触发、策略不匹配等均可过 G5 | 校验 schema_version=2、checks 数组/id/required 字段、**重算聚合**（status/passed/exit_code 必须与 checks 一致）、按当前策略校验必备检查（tests/required tools/independent/UI）、tests 执行证据(command+exit=0)、builtin secret 为空、PDE verdict/覆盖率/分数/门禁、导入报告与截图证据有效性、code+requirements+policy 快照与 `config_used` 策略一致 | P0-1j: 修复前未能有效拒绝(验证器宽松) → 通过：合法合成报告 accepted；伪造/incomplete 检查、缺 pde_visual、schema 错、策略篡改、缺测试证据、pde 门禁触发均 rejected |
| P1-4 证据快照完善 | 仅代码内容指纹（单指纹），未关联需求规范与质量策略；截断(MAX_FILES)、大文件(2MB)、不可读文件降级未记录 | `snapshot.js` schema v2：分别捕获 code（git commit/branch+内容指纹）、requirements（OpenSpec specs/proposal、DESIGN.md、current_version scope、active/current change）、policy（规范化质量策略）；`degradation` 记录 truncated/max_files、large_files(size+mtime)、unreadable_files(size+mtime)；引擎状态目录(.devengine/.pde/openspec/docs/vendor)默认排除；自定义 `--out` 报告文件自动进入 `excluded_rel_paths` 防止自失效；需求/策略变化使 G5 失效 | P1-4: 修复前失败(无三联指纹/自失效/degradation 未记录) → 通过 |
| P1-5 G6 状态重验 | `gateStatus()` 只比较 G6 记录的 code snapshot 与当前代码，不检查发布清单文件是否还在、内容 sha256 是否一致，也不在 G5 失效/需求变化时重验 | `gateStatus()` 每次读取 G6 记录：检查发布清单存在性、内容 sha256 与批准时一致、仍满足发布清单规则、G5 仍 passed/waived、code+requirements 快照未变；任一不满足 → `invalidated` 并附原因；清单恢复原内容可恢复 passed（内容哈希匹配） | P1-5: 修复前失败 → 通过（修改清单→invalidated(sha256 mismatch)；删除→invalidated(no longer exists)；代码改动→G5/G6 连锁 invalidated） |
| P1-6 豁免作用域 | `waived` 仅记录 authorized_by/reason/risk/scope/expires，未绑定代码版本与需求范围；代码或需求变化后豁免仍有效 | waiver 记录新增 `applicable_code`（commit+fingerprint）、`applicable_requirements`（fingerprint+scope）、`code_snapshot`、`requirements_snapshot`；`gateStatus()` 对比当前代码与需求快照，变化则标 `invalidated`（不当作 passed） | P1-6: 修复前失败(无作用域绑定) → 通过（代码变更/spec 变更/version scope 变更均 invalidated） |

## 2. 修复前后逐项测试对比（真实运行结果）

| 测试项 | 修复前基线 | 最终结果 | 最终摘要 |
|---|---|---|---|
| P0-1g | FAIL | PASS | ui_scope=required → incomplete; UI change/title → required; UI source file → required; backend-only --no-ui → not_applicable |
| P0-1h | FAIL | PASS | incomplete(0.6) → --visual-findings (real screenshot) → status=pass → gate G5 passed |
| P0-1i | FAIL | PASS | import real PDE report → DevEngine pass → G5 pass; tampered coverage=0.6 report rejected; stale report rejected after code change |
| P0-1j | PASS | PASS | valid=accepted; forged=rejected; missing-required=rejected; bad-schema=rejected; policy-mismatch=rejected; missing-evidence=rejected; pde-gates=rejected |
| P1-4 证据 | （本轮新增用例，修复前基线未包含） | PASS | three-part snapshot ok; report outside .devengine validated; state writes stable; requirements/policy drift invalidates G5; degradation truncated=true large=1 |
| P1-5 | （本轮新增用例，修复前基线未包含） | PASS | G6 revalidates checklist existence + sha256 + G5/snapshot; content change / deletion / code change all → invalidated |
| P1-6 | （本轮新增用例，修复前基线未包含） | PASS | waiver records applicable code+requirements snapshots; code change / spec change / version scope change → invalidated |

- 修复前基线文件：`tests/evidence/stability-before-fix.json`（本轮新增的 P0/P1 负向用例在其中主要记录为修复前实现下的失败/未覆盖；完整第一轮基线为 0/20）
- 最终稳定性：**28/28 通过** — `tests/evidence/stability-results.json`（含第一轮 21 项 + 本轮 7 项）
- DevEngine 验收：**14/14** — `tests/evidence/test-results.json`
- PDE 验收：**14/14** — `personal-design-engine/tests/evidence/test-results.json`

## 3. 涉及源码

- `scripts/lib/snapshot.js`：重写为 v2（code/requirements/policy 三联指纹、degradation 明细、excludeRelPaths 支持、`compareAll`/`compareRequirements`/`comparePolicy`/`latestCodeMtime`）。
- `scripts/lib/quality.js`：重写（UI 必要性判定、visual-findings 透传、import-pde-report 校验、PDE 报告重算聚合、`validateReviewEvidence` 全量强校验、`validatePdeReport`、`aggregateChecks`、报告输出 requirements/policy 快照）。
- `scripts/lib/handoff.js`：`gateStatus` 动态重验 G5（含需求/策略漂移）、G6（清单存在性+sha256+G5+快照）、waiver 适用范围；`setGate` G5/G6 记录三联快照与 waiver 作用域；`recordReview` 记录需求/策略快照并在漂移时失效 G5；`buildResume` 增加需求/策略漂移警告。
- `scripts/lib/pde.js`：`review()` 允许在 `--json` 前传 CLI 参数。
- `scripts/lib/cli.js`：review 透传 `--visual-findings` / `--import-pde-report` / `--no-ui` / `--ui-scope`；计算 `--out` 报告相对路径并排除出自代码指纹（含 realpath 处理）。
- `tests/stability-tests.js`：新增 7 项（P0-1g/1h/1i/1j、P1-4/5/6）负向与闭环测试。
- 文档：`VERSION` 1.1.1、`CHANGELOG.md`、`skills/.../SKILL.md`、`docs/usage.md`、`README.md`、`docs/stability-review-report.md`（修正第一轮 21/21→v1.1.1 28/28 与 CI 运行标注）。

## 4. 验收纪律与状态分层

| 项 | 状态 | 说明 |
|---|---|---|
| P0-1g/1h/1i/1j、P1-4/5/6 代码行为 | **已实际验证** | 真实 CLI 子进程 + 真实 PDE review + 负向断言，28/28 |
| 原有全部功能（A–J 场景、运维同步/更新/回滚/卸载、知识边界） | **已实际验证** | DevEngine 14/14 + PDE 14/14 |
| 跨平台 CI（macOS/Linux/Windows） | **已实际验证（v1.1.0 run 49514134785；v1.1.1 见下方 CI 记录）** | GitHub Actions 真实运行；v1.1.1 提交后重新触发确认 |
| 跨客户端真实会话（Codex/Claude Code/Cursor/OpenCode/Gemini/Copilot） | **未验证/受阻** | 上一轮已如实记录：Codex 账户用量限制、Claude Code 第三方网关 503、其余无 CLI |
| 真实 A/B 生成实验 | **未验证** | 仅框架就绪（`tests/ab-experiment/`），未运行真实模型，不虚构 |
| 审美校准 | **需要用户确认** | 样本在 `personal-design-engine/preferences/calibration/`，未写入任何虚构个人偏好 |

## 5. 已知限制与变更提示

1. **旧格式报告不兼容**：v1.1.0 生成的 review 报告缺少 requirements/policy 快照，强化后的 G5 验证会拒绝；升级后每个项目需重新运行一次 `devengine review`。
2. **UI 必要性判定为启发式**：基于 `ui_scope` 配置 + 变更文本关键词 + 文件类型/路径/JSX 标记；可能误报（可用 `--no-ui` 或项目 `ui_scope: not_applicable` 覆盖）或漏判（用 `ui_scope: required` 或 `--ui-scope required`）。
3. **G5 仍要求先有可验证的 review 报告**：纯 Quick 小任务可用 `gate G5 waived --authorized-by --reason --risk --scope --expires` 显式豁免（状态 `waived`，绑定当前代码/需求范围）。
4. **PDE 主观评分完成依赖视觉能力**：`--visual-findings` 需引用真实存在的截图路径（由 PDE 生成）；无视觉模型时需人工提交 findings 或导入已完成的 PDE 报告。
5. **报告自排除范围**：自定义 `--out` 在项目内时会进入 `excluded_rel_paths`；若手工把其他证据文件放入项目代码目录，需重新 review 或确保其属于被排除的引擎目录。
6. **本轮未新增**：统一事务更新、GUI、数据库、多 Agent 调度平台或额外引擎。核心功能在此冻结，进入真实业务项目试用阶段。

## 6. 真实 CI 记录（v1.1.1 提交后）

- 运行：GitHub Actions run **49523827772**（commit `f0da3f2` 推送触发；仓库 `s977422352/personal-ai-engine`，workflow `CI`）
- 结果：**ubuntu-latest ✅ / macos-latest ✅ / windows-latest ✅ 全部通过（3/3）**
- 覆盖步骤：锁定依赖安装（PDE/DevEngine `npm ci --ignore-scripts`）、Playwright Chromium headless shell、Skill 校验+doctor、中文/空格路径启动器测试、copy 模式 sync/uninstall、PDE 验收测试（14/14）、DevEngine 验收测试（14/14）、DevEngine 稳定性/闭包测试（28/28）、pai status/doctor
- GitHub API 查询时间：2026-12-15 19:01 (本地)

