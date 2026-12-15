# 第一轮独立架构审查 — 稳定性修复报告

- 日期：2026-12-15
- 版本：DevEngine 1.1.0 · PDE 1.1.0（第一轮）；之后第二/三轮闭包修复至 **DevEngine 1.1.1**，见 `docs/closure-review-report.md`
- 第一轮修复前基线：`tests/evidence/stability-before-fix.json`（0/20 通过，18.2s）
- 第一轮修复后回归：`tests/evidence/stability-results.json`（第一轮为 21/21；v1.1.1 扩展后为 28/28，详见 closure-review-report）
- 功能验收回归：DevEngine `14/14` · PDE `14/14`

## 1. 复核结论（修复前确实存在的问题）

| 项 | 修复前行为（已由测试复现） | 修复后行为 |
|---|---|---|
| P0-1 质量聚合 | PDE 不可用/输出不可解析/needs_visual_review/必需工具跳过/超时/未跑测试 全部返回 `pass_with_gaps` 或 `pass`（0/6 负向测试通过） | 统一 check 状态契约；任一必需项不满足 → `incomplete`/`error`/`fail`，退出码非 0；只有全部必需项 `pass` 才 `pass` |
| P0-2 门禁证据 | `gate G5 passed` 无证据或任意自由文本均被接受；无 waiver 状态；G6 无证据可 passed/skipped | G5 必须指向当前代码快照的有效审查报告 JSON；G6 必须完整发布清单（≥3 勾选 + version/changelog/rollback）且 G5 passed/waived；waiver 需 5 字段且状态 `waived`（过期→`expired`）；G5/G6 不可静默 skipped；进入 release/feedback 阶段有前置门禁 |
| P0-3 代码快照 | 审查/测试/门禁均不绑定代码版本；代码改动后 G5 仍 passed；非 Git 无降级 | `snapshot.js` 记录 commit/分支/代码内容指纹（含未提交/未跟踪，排除引擎状态目录）；resume 检测不一致→G5 `invalidated` + warnings；重新审查后可恢复 G5；非 Git 用文件指纹 |
| P1-4 Monorepo | 无根入口；不同目录自动发现缺失；update 会覆盖知识库/local.yaml | `pai` 入口（status/doctor/sync/install/update/uninstall）；env > 同级目录 > HOME 自动发现；`npm ci --ignore-scripts` 可复现安装；update 保护 `engines/knowledge/*.yaml` 与 `config/local.yaml` |
| P1-7 单源一致性 | 无 OpenSpec↔state↔handoff↔AGENTS 一致性检测；state/project.yaml 损坏被静默当默认；无并发锁 | `state check [--fix]` 检测并修复分叉、警告多活跃 change/过期快照；`state repair` 备份重建损坏 state；project.yaml 损坏报 error；文件锁保护（8 并发写入零丢失） |
| P2-9 审美私有化 | 个人审美档案位于公开仓库 `personal-design-engine/preferences/` | 移至 `${PDE_STATE_DIR:-~/.pde}/preferences/`，自动迁移旧数据，`.gitignore` 保护，公开仓库提供中性校准包 |
| P2-10 安装/命令安全 | sync 无条件删除/覆盖同名目录；atomicWrite 破坏符号链接；test_command 经 shell 执行可注入 | 仅替换记录在案的 PDE/DevEngine 托管副本，其他目录/链接跳过并报告；符号链接写穿目标；test_command 不使用 shell，元字符/命令替换被拒绝 |

## 2. 修复前后逐项对比（真实测试输出）

| 测试项 | 修复前 | 修复后 | 复现失败信息（修复前） | 修复后摘要 |
|---|---|---|---|---|
| P0-1a PDE 不可用 (--ui, PDE_HOME 缺失) 不能完整通过 | FAIL | PASS | unexpected status pass_with_gaps | status=incomplete, pde_check=incomplete, exit=1 |
| P0-1b PDE 输出解析失败 → error/incomplete，不能通过 | FAIL | PASS | unexpected status pass_with_gaps | status=error, pde_check=error |
| P0-1c PDE verdict=needs_visual_review (覆盖 60%) 不能完整通过；需满足覆盖/主观要求 | FAIL | PASS | expected pde_visual check incomplete/fail; checks=[] | status=incomplete, pde_verdict=needs_visual_review, coverage=0.6, exit=1 |
| P0-1d 已安装的必需外部工具被跳过 / 超时失败 → 不能通过 | FAIL | PASS | tool:ruff check not incomplete/error: [] | status=incomplete, tool:ruff=incomplete |
| P0-1e 外部工具执行超时 → 不能通过 | FAIL | PASS | tool:ruff not error/incomplete: [] | status=error, tool:ruff=error |
| P0-1f 必要测试未执行 → 不能完整通过 | FAIL | PASS | tests check not incomplete: [] | status=incomplete, tests=incomplete |
| P0-2a G5 无证据 passed 必须被拒绝；G0 仍允许灵活通过 | FAIL | PASS | G5 passed without evidence was accepted | G5 no-evidence rejected; G0 flexible pass allowed |
| P0-2b G5 仅带任意字符串证据不能通过；必须指向有效审查报告且与当前代码快照一致 | FAIL | PASS | G5 arbitrary string evidence accepted | stale evidence rejected after code change; baseline review status=pass |
| P0-2c 人工豁免需完整记录（授权/原因/风险/范围/过期），且状态为 waived 非 passed | FAIL | PASS | valid waiver rejected:  ✘ gate status must be pending\|passed\|blocked\|skipped
 | incomplete waiver rejected; complete waiver recorded with status=waived |
| P0-2d G6 passed 需要真实发布清单证据（含回滚与勾选项）且 G5 已通过/豁免 | FAIL | PASS | G6 passed with no evidence accepted | G6 rejects missing checklist, incomplete checklist, and missing G5 |
| P0-3a 审查/测试证据绑定代码快照；代码改动后 resume 标记 G5 失效并警告 | FAIL | PASS | review not pass: {} | snapshot captured; edit → invalidated + warning; G5 blocked until re-review; re-review restores pass |
| P0-3b 非 Git 项目合理降级：文件指纹仍可绑定证据与检测不一致 | FAIL | PASS | no-git review not pass: {} | non-git fingerprint works; mismatch invalidates G5 |
| P1-4 同级目录自动发现 + 环境变量覆盖 + 独立调用保留 | FAIL | PASS | sibling PDE not discovered: {"subsystem":"personal-design-engine","available":fa | sibling auto-discovery works; env override wins |
| P1-4b monorepo 根入口 (pai) 存在并可 status/doctor | FAIL | PASS | no monorepo management entrypoint found in ~/bin/pai, /Users/shig | entrypoint=<PAI_HOME>/bin/pai.js works |
| P1-7 OpenSpec tasks 与 state 一致性检测/修复、多活跃 change 警告 | FAIL | PASS | state check missing/failed: ✘ 未知命令：state（运行 devengine help）
 | detected mismatch, --fix reconciled from OpenSpec tasks.md, multiple active change warned |
| P1-7b 状态文件损坏检测与修复（不静默覆盖）；并发更新不丢失 | FAIL | PASS | corruption not reported: undefined | corruption detected, writes refused, repair works; 8 parallel updates all persisted |
| P2-10a 不覆盖用户已有同名真实目录；符号链接全局配置写入不破坏链接 | FAIL | PASS | EEXIST: file already exists, symlink '/var/folders/m6/9740k_z53y12ftrxbjgn7s0r00 | existing user skill dir protected; symlinked config preserved |
| P2-10b 项目配置的 test_command 不允许 shell 元字符注入 | FAIL | PASS | tests check should be error/fail/incomplete: null | metachar rejected: tests=error, marker_created=false; corrupted project.yaml → error |
| P2-10c 更新/回滚保护私有知识/偏好数据不被覆盖 | FAIL | PASS | update overwrote private knowledge store | update preserved private knowledge store and local config |
| P2-9 审美档案与公开仓库分离；校准样本存在 | FAIL | PASS | learn list missing store_path | taste store relocated to state dir (preferences/preferences); calibration pack present |

## 3. 涉及源码

**DevEngine (`~/personal-development-engine`)**
- 新增 `scripts/lib/snapshot.js`（代码快照/指纹/比较）；新增 `tests/stability-tests.js`（20 项负向+回归）。
- `scripts/lib/quality.js`：重写为统一检查状态契约、必需/可选工具配置、超时/解析失败/项目配置损坏检测、gitleaks 临时报告文件、PDE 覆盖率与 verdict 判定、`validateReviewEvidence`/`validateReleaseEvidence`。
- `scripts/lib/handoff.js`：重写证据驱动门禁、waiver、phase 前置检查、`inspectConsistency`/`repairState`/`recordReview`、`validateReviewEvidence` 校验快照、`gateStatus` 动态失效。
- `scripts/lib/config.js`：`inspectState`（不掩盖损坏）、`loadStateStrict`、`mutateState`（文件锁原子读改写）、`inspectProjectConfig`。
- `scripts/lib/util.js`：超时识别、`parseCommandLine`/`runUserCommand`（无 shell 执行）、`withFileLock`、`atomicWrite` 符号链接写穿、`pdeHome` 同级自动发现、`runTool`/`resolveCommand`（Windows）。
- `scripts/lib/adapters.js`：安全 `installSkillLink`（不覆盖非托管目录/外部链接）、路径限定备份。
- `scripts/lib/cli.js`：review/gate/phase/redis `state` 命令、sync 跳过处理、update 保护私有数据、resume/status 显示完整性。
- `scripts/lib/pde.js` 无改动（由 `util.pdeHome` 提供同级发现）。
- `skills/.../SKILL.md`、`workflows/review.md`、`CHANGELOG.md`、`VERSION`（1.1.0）。

**PDE (`~/personal-design-engine`)**
- `scripts/lib/config.js`：`tastePath` 迁至 `stateDir/preferences`，旧位置自动迁移，`tasteStorageInfo`。
- `scripts/lib/util.js`：`atomicWrite` 保留符号链接。
- `scripts/lib/adapters.js` + `cli.js`：安全安装/跳过非托管目录、同步逻辑；`learn list --json` 输出 `store_path`。
- `scripts/lib/visual.js`：Playwright headless-shell 缓存路径（macOS/Linux/Windows）。
- 新增 `preferences/README.md`、`preferences/calibration/{README.md,pair-a.html,pair-b.html}`；删除/忽略仓库内私人 taste 文件；`.gitignore` 更新。
- `CHANGELOG.md`、`VERSION`（1.1.0）、`tests/run-tests.js` 适配私有存储与版本无关断言。

**Monorepo (`~/personal-ai-engine`)**
- 新增 `bin/pai`、`bin/pai.js`（统一管理入口）；`.github/workflows/ci.yml`（ubuntu/macos/windows × Node 22.20.0 矩阵）。

## 4. 验证证据汇总

- 稳定性负向/回归测试：**v1.1.0 第一轮为 21/21（修复前 0/20）；v1.1.1 闭包测试扩展后为 28/28** — `tests/evidence/stability-results.json`。
- DevEngine 功能验收：**14/14 通过** — `tests/evidence/test-results.json`。
- PDE 功能验收：**14/14 通过** — `personal-design-engine/tests/evidence/test-results.json`。
- 隔离 HOME 模拟 CI 流程（macOS 本机，v1.1.0）：PDE 14/14、DevEngine 14/14、稳定性 21/21（v1.1.1 为 28/28）；含中文+空格路径启动器、copy 模式同步/卸载。
- **GitHub Actions 真实 CI（历史记录：run 49514134785, commit a5418f6, v1.1.0）：Ubuntu ✅ / macOS ✅ / Windows ✅ 全部通过** — 含依赖锁定安装、Playwright headless shell、中文+空格路径、copy 模式 sync、全部三套测试与 pai 状态检查。v1.1.1 提交后的最新 CI 运行结果见 `docs/closure-review-report.md`。
- 真实客户端尝试记录：`docs/evidence/client-verification/README.md`。
- A/B 真实实验设计+框架：`docs/ab-experiment.md`、`tests/ab-experiment/`（未运行真实模型，因为 Codex 账户限流与 Claude Code 网关 503；未编造数据）。

## 5. 已实际验证 vs 仅静态检查 vs 模拟通过 vs 未验证

| 项 | 状态 | 说明 |
|---|---|---|
| P0-1/2/3、P1-4、P1-7、P2-9/10 代码行为 | **已实际验证** | 真实 CLI 子进程执行 + 负向断言（第一轮 20/20；v1.1.1 扩展后 28/28） |
| PDE/DevEngine 原有功能回归 | **已实际验证** | 本地 14/14 + 14/14 |
| GitHub Actions CI | **已实际验证** | v1.1.0：run 49514134785（ubuntu/macos/windows 3/3 通过）；v1.1.1：见 closure-review-report 中记录的最新 run |
| Windows/Linux 原生运行 | **CI 已验证（GitHub runner）** | GitHub Actions ubuntu-latest / windows-latest 实机 runner 运行三套测试通过；本地仅 macOS 实机 |
| ZCode 加载 Skill | **已实际验证** | 本会话系统技能列表出现 personal-development-engine / personal-design-engine |
| Codex 真实会话 | **部分验证（受阻）** | 0.177.4 可执行；`codex exec` 能启动并输出 JSONL；因账户用量限制（usage limit）未获得模型回复 |
| Claude Code 真实会话 | **部分验证（受阻）** | 可执行并初始化 session/工具列表；当前第三方网关持续 503；未获得模型回复 |
| Cursor/OpenCode/Gemini/Copilot 真实会话 | **尚未验证** | 当前机器无对应可执行 CLI/未安装客户端 |
| 真实 A/B 生成实验 | **尚未验证** | 设计与可执行框架已完成；需要可用模型配额后运行 6–12 次生成 |
| 审美校准用户选择 | **需要用户确认** | 校准包已就绪（`preferences/calibration/`），未写入任何虚构个人偏好 |

## 6. 剩余问题与真实使用限制

1. **模型配额/网关阻断真实端到端验证**：Codex 用量限制、Claude Code 第三方网关 503；在恢复前无法给出真实客户端会话通过结论。
2. **CI 尚未在 GitHub 上实际运行**：工作流已提交；首次 push 后需在 GitHub Actions 查看 Ubuntu/Windows 结果（可能需修正平台差异如 shell 引号、playwright 浏览器依赖）。
3. **SQLite/OpenSpec 行为边界**：`devengine state check` 只解析 `tasks.md` 中的 `- [ ]` 复选框格式（OpenSpec 默认格式）；其他 schema 需扩展。
4. **`devengine gate G5 passed` 要求先运行 review 并生成 review 报告**：未运行 `devengine review` 会拒绝；这是有意设计，但 Quick 小任务也需生成 review 报告才能过 G5（可用 `gate G5 waived ...` 记录人工豁免）。
5. **可选安全工具**（ruff/semgrep/gitleaks/trivy）本机未安装：review 将缺失标为 `not_applicable`，不影响 pass，但项目可配置 `quality.required_tools` 强制要求。
6. **PDE 视觉主观项**：`--ui` 仍返回 `needs_visual_review`（覆盖率 60%）→ DevEngine 判 `incomplete`；若项目想允许部分覆盖通过，可配置 `quality.pde.min_coverage: 0.6`（会显式记入 config_used）。
7. **兼容性**：DevEngine 1.1.0 的 `review` JSON 顶层字段由 `verdict` 改为 `status`（`verdict` 保留同值别名）；旧脚本若检查 `verdict === "blocked"` 需更新。
8. **尚未做**：大型 GUI、数据库、多 Agent 调度平台、长期服务 —— 按本轮要求未新增。

## 7. 结论与下一阶段建议

- 本轮 P0/P1/P2 可落地修复项已全部实现并经过真实负向测试与回归；核心功能冻结，进入真实业务项目试用阶段。
- 建议先在 1–2 个真实业务项目试用（标准模式 + Quick 模式 + UI 任务），观察：G5 证据要求是否过重、review 状态是否被 Agent 正确使用、跨模型 resume 是否足够、pai 安装是否顺畅。
- 待模型配额/网关恢复后运行真实跨客户端测试与 A/B 实验（`docs/ab-experiment.md`），再决定是否需要调整。
- 不继续扩展引擎功能本身。
