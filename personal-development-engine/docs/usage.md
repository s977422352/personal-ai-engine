# 安装与使用文档

## 1. 环境要求（当前机器实测）
| 组件 | 要求 | 本机 |
|---|---|---|
| Node.js | DevEngine ≥18；OpenSpec CLI ≥22.20 | v22.20.0 ✅ |
| Git | ≥2.0 | 2.50.1 ✅ |
| PDE（可选但建议） | `~/personal-design-engine` v1.0.0 | 已安装 ✅ |
| 可选本地质量工具 | ruff / semgrep / gitleaks / trivy | 未安装（review 记为 gap） |
| 客户端 | Claude Code / Codex / Cursor / OpenCode / Gemini / Copilot / ZCode | 已同步 claude-code/codex/cursor/opencode；ZCode 已实际加载 Skill |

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
| Codex CLI/App | `~/.agents/skills/personal-development-engine` | `~/.codex/AGENTS.md`（PDE 区块保留） |
| OpenCode | 共享 `~/.agents/skills/personal-development-engine` | `~/.config/opencode/AGENTS.md` |
| Cursor | `~/.cursor/skills/personal-development-engine` | 无标准全局文件（Settings→Rules 粘贴 `adapters/generic/global-instructions.block.md`） |
| Gemini CLI | `~/.gemini/skills/personal-development-engine`（未安装，定义就绪） | `~/.gemini/GEMINI.md` |
| GitHub Copilot | `~/.copilot/skills/personal-development-engine`（未安装，定义就绪） | 无统一全局文件 |
| ZCode/其他 | 通过 `~/.agents/skills` 已发现 | — |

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
`devengine review --run-tests --ui http://localhost:3000 --independent`
输出 verdict：`pass`（证据齐全）｜`pass_with_gaps`（有未执行检查，如未装 ruff/semgrep/gitleaks/trivy 或未跑测试）｜`blocked`（测试失败/密钥/PDE 门禁触发/ruff 报错/critical）→ 非零退出码，不得宣布完成。
报告保存 `.devengine/reviews/run-<ts>.json`；同时更新 `state.last_review` / `state.last_test`。
独立性：`--independent` 声明独立上下文审查；否则明确标记 `independent_review_completed: false`，不假装独立审查。

## 8. 常见问题
| 问题 | 处理 |
|---|---|
| `devengine: command not found` | 用 `~/personal-development-engine/bin/devengine` 或加入 PATH |
| Claude/Codex 没看到 Skill | 重启会话；确认 `~/.claude/skills/personal-development-engine/SKILL.md` / `~/.agents/skills/...`；Codex 用 `/skills` 或 `$personal-development-engine` |
| 误触发完整流程 | 直接说明或 `devengine route "..." --mode quick`；知识问答应 `skip` |
| PDE 不可用 | `devengine status` 显示 `PDE 不可用`；按项目 `DESIGN.md` 降级并告知用户 |
| OpenSpec change 已存在 | `devengine change use <id>` 继续；或换新 id |
| 想用 Spec Kit | 在项目 `.devengine/project.yaml` 设 `spec_backend: spec-kit` 并自行安装；不同时使用 OpenSpec |
| 更新后异常 | `devengine rollback` |
| 卸载全局注册 | `devengine uninstall --yes`（保留仓库/知识/PDE，仅移除 DEVENGINE 托管项） |
