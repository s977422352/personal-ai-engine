# 安装与使用文档

## 1. 环境要求（当前机器实测）
| 组件 | 要求 | 本机 |
|---|---|---|
| Node.js | DevEngine ≥18；OpenSpec CLI ≥22.20 | v22.20.0 ✅ |
| Git | ≥2.0 | 2.50.1 ✅ |
| PDE（可选但建议） | `~/personal-design-engine` v1.1.1 | 已安装 ✅ |
| 可选本地质量工具 | ruff / semgrep / gitleaks / trivy | 未安装（review 记为 gap） |
| 客户端 | Claude Code / Codex / Cursor / OpenCode / Gemini / Copilot / ZCode | 已同步 claude-code/cursor/opencode/zcode；**Codex 通过 `adapters.disabled` 停用**；ZCode 已实际加载 Skill |

## 2. 安装与注册（已完成）
```bash
# 引擎位于 ~/personal-development-engine（可用 DEVENGINE_HOME 指定）
cd ~/personal-development-engine
(cd vendor/tools && npm install --ignore-scripts --no-audit --no-fund)   # 仅 vendor OpenSpec 2.4.1
./bin/devengine doctor
./bin/devengine sync          # 仅注册检测到的客户端；幂等；写前备份
ln -s ~/personal-development-engine/bin/devengine ~/.local/bin/devengine   # 已完成
```
Windows：`$env:DEVENGINE_HOME="$HOME\personal-development-engine"; $env:Path="$DEVENGINE_HOME\bin;$env:Path"`；`devengine sync --method copy` 免符号链接权限。

## 3. 自动发现
| 客户端 | DevEngine Skill 路径 | 全局指令（DEVENGINE 托管区块） |
|---|---|---|
| Claude Code | `~/.claude/skills/personal-development-engine` | `~/.claude/CLAUDE.md`（PDE 区块保留） |
| Codex CLI/App | `~/.agents/skills/personal-development-engine`（本机停用，不注册） | `~/.codex/AGENTS.md`（本机停用，不写入） |
| OpenCode | `~/.config/opencode/skills/personal-development-engine` | `~/.config/opencode/AGENTS.md` |
| ZCode | `~/.zcode/skills/personal-development-engine` | 无全局托管区块 |
| Cursor | `~/.cursor/skills/personal-development-engine` | 无标准全局文件（Settings→Rules 粘贴 `adapters/generic/global-instructions.block.md`） |
| Gemini CLI | `~/.gemini/skills/personal-development-engine`（未安装，定义就绪） | `~/.gemini/GEMINI.md` |
| GitHub Copilot | `~/.copilot/skills/personal-development-engine`（未安装，定义就绪） | 无统一全局文件 |
| 其他/通用 | 通过 `adapters/generic` 片段或未停用的适配器 | — |

> 机器级停用：在 `config/local.yaml` 写 `adapters:
>   disabled: [codex]`（git-ignored）。被停用的适配器在 `sync`/`doctor` 中标记 `disabled`，`sync` 会跳过并清理引擎自身的旧 Skill 链接与托管区块。

触发场景：新产品想法、项目立项、需求分析、功能规划、技术选型、架构设计、软件开发、重构、Bug 修复、代码审查、测试、发布交付、项目接管、研发进度恢复；UI/UX 任务自动转 PDE；纯知识问答/技术咨询/简单示例不触发流程。

## 4. 项目接入（可选，不初始化也能被全局 Skill 发现）
```bash
cd <your-project>
devengine init                                  # 自动识别模式（探索/标准/全量/接管）
devengine init --mode full --product-type commercial --goal "v0.1 ..." --description "..."
devengine init --mode rescue --product-type legacy
```
生成：
```
.devengine/{project.yaml, state.yaml, handoff.yaml, backlog.yaml, decisions/, reviews/}
openspec/{config.yaml, specs/, changes/}       # OpenSpec 单一规范后端（遥测关闭）
docs/{product,design,architecture/adr,planning,quality,release}/
docs/design/DESIGN.md                           # 仅当项目没有 DESIGN.md 时引用 PDE 模板生成
AGENTS.md                                       # 项目约定 + DEVENGINE:HANDOFF 快照
```
若已有 `openspec/config.yaml` 会复用；若已存在 DESIGN.md 不覆盖。初始化不复制全局知识库或 PDE 资产。

## 5. 日常工作流速查
```bash
devengine route "需求文本" [--json] [--mode explore|quick|standard|full|rescue|skip]
devengine status [--json]               # 当前项目/模式/阶段/门禁/PDE/OpenSpec
devengine resume [--json]               # 恢复/交接：更新 handoff.yaml + AGENTS.md 快照
devengine scope add "想法" --bucket next|optional|must|explore|rejected
devengine scope change add "新需求" --desc "..."   # 影响分析，默认 proposed 不进入当前版本
devengine scope change approve CR-001 --bucket must   # 需用户明确同意
devengine scope version set v0.1 --goal "..." --in-scope "a,b" --out-of-scope "c"
devengine change new add-feature --description "..."   # OpenSpec change（proposal/specs/design/tasks）
devengine change validate / status / use <id> / instructions <id> [artifact]
devengine adr new "标题" --status accepted --context ".." --decision ".."
devengine phase <name> --next "..." ; devengine task <id> --status done|in_progress|blocked|todo
devengine gate <G0-G7> passed|blocked|pending|intentionally_skipped --evidence "..." --note "..."
# G5 必须：先 devengine review 生成报告，再 gate G5 passed [--evidence <report.json>]（自由文本被拒绝）
# 人工豁免：devengine gate G5 waived --authorized-by <who> --reason .. --risk .. --scope .. --expires YYYY-MM-DD
# G6 passed 需 docs/release/RELEASE.md（≥3 勾选 + version/changelog/rollback）且 G5 passed/waived
# 新增：devengine state check [--fix] | devengine state repair
devengine issue known_issues|risks|blockers "描述" [--severity high]
devengine review [--run-tests] [--ui <url|file>] [--independent] [--test-command "npm test"]
devengine learn add|verify|promote|reject ... ; devengine learn pref add|list|archive
devengine doctor | sync | validate-skill | update check|apply|list | rollback | uninstall --yes
```

## 6. 模式与门禁速查
- Explore：Phase 0–1 + 时间盒 + 隔离 PoC → G0（proceed/adjust/pause/stop）
- Quick：修改范围 → 实现 → 必要测试 → 状态更新（无 PRD/架构文档）
- Standard：OpenSpec change → 技术方案 → 任务 → 实现/测试 → 质量 → G1/G4/G5
- Full：Phase 0–10 + G0–G7；Phase 4 Design 调用 PDE；重大方向需用户确认
- Rescue：逆向理解 → 债务评估 → 恢复可运行基线 → 最小规范 → 渐进改进（G3/G4/G5），禁止默认推倒重来
- skip：知识问答/技术咨询直接回答
- 只有重大产品方向/范围变更/不可逆决策/生产发布/额外权限需要用户确认。

## 7. 质量审查解读
```bash
devengine review --run-tests --ui http://localhost:3000 [--visual-findings vf.json] [--import-pde-report pde-report.json] [--no-ui] --independent [--required-tools ruff,gitleaks] [--skip-tool semgrep]
```
统一检查契约：每项检查状态为 `pass | fail | incomplete | not_applicable | error`；总体 `status`：任一 fail → `fail`；否则任一 error → `error`；否则任一必需检查 incomplete/not_applicable → `incomplete`；全部必需检查 pass → `pass`（只有 `pass` 退出码为 0）。

**UI 审查必需性（自动判断）**：未传 `--ui` 时，若项目配置 `ui_scope: required`、当前 change/版本范围文本含 UI 关键词、或仓库存在 UI 源文件（`.html/.css/.vue/.svelte`、UI 目录路径、含 JSX/TSX/class 标记的文件），则 `pde_visual=incomplete`，不再默认 `not_applicable`；仅后端项目可用 `--no-ui` 或 `ui_scope: not_applicable`。强制要求用 `--ui-scope required`。

**完整视觉验收闭环**：先 `devengine review --run-tests --ui <target>`（PDE 通常返回 `needs_visual_review` → `incomplete`）；再把带真实截图路径的主观发现通过 `--visual-findings <json>` 传回（或 `--import-pde-report <pde-report.json>` 导入已有 PDE 报告并严格校验），PDE verdict 变为 `pass` → DevEngine `status=pass` → `devengine gate G5 passed`。无截图证据的视觉发现会被 PDE 拒绝。

**以下情况不得判 pass**：PDE 不可用；PDE 输出不可解析；PDE verdict 为 `fail`/`needs_work`/`needs_visual_review`；覆盖率低于 `quality.pde.min_coverage`（默认 1.0）或 PDE 分数低于目标；必要测试未执行；已安装的必需工具被跳过；外部工具超时/报错/解析失败；内置密钥扫描命中；`.devengine/project.yaml` 损坏。未安装的可选工具记为 `not_applicable`（非阻塞）；在 `quality.required_tools` 声明后变为必需。

**证据绑定与门禁**：报告保存 `.devengine/reviews/run-<ts>.json` 并更新 `state.last_review/last_test`；报告内嵌代码快照（git commit/分支/内容指纹）、需求快照（OpenSpec specs/proposal/DESIGN.md/版本范围/change）与质量策略快照。代码、需求范围或策略变化会让已通过的 G5 自动 `invalidated`。`gate G5 passed` 会用 `validateReviewEvidence` 重新校验 schema、必备检查、执行证据、策略一致性与聚合结果（不信任报告自称的 status=pass）。`gate G6 passed` 需发布清单且 G5 有效；`resume`/`gate` 每次重新验证发布清单存在性与 sha256。人工豁免 `gate G5 waived ...` 记录适用代码版本与需求范围，任一变化即失效。
独立性：`--independent` 声明独立上下文审查；否则明确标记 `independent_review_completed: false`，不假装独立审查。

## 8. 常见问题
| 问题 | 处理 |
|---|---|
| `devengine: command not found` | 用 `~/personal-development-engine/bin/devengine` 或加入 PATH |
| Claude/Codex 没看到 Skill | 重启会话；确认 `~/.claude/skills/personal-development-engine/SKILL.md`；Codex 检查是否被 `adapters.disabled` 停用，未停用时确认 `~/.agents/skills/...` 并用 `/skills` 或 `$personal-development-engine` |
| 误触发完整流程 | 直接说明或 `devengine route "..." --mode quick`；知识问答应 `skip` |
| PDE 不可用 | `devengine status` 显示 `PDE 不可用`；按项目 `DESIGN.md` 降级并告知用户 |
| OpenSpec change 已存在 | `devengine change use <id>` 继续；或换新 id |
| 想用 Spec Kit | 在项目 `.devengine/project.yaml` 设 `spec_backend: spec-kit` 并自行安装；不同时使用 OpenSpec |
| 更新后异常 | `devengine rollback` |
| 卸载全局注册 | `devengine uninstall --yes`（保留仓库/知识/PDE，仅移除 DEVENGINE 托管项） |
