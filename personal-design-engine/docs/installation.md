# 中文安装与使用文档

## 1. 环境要求

| 组件 | 要求 | 当前机器实测 | 说明 |
|---|---|---|---|
| Node.js | ≥ 18 | 22.20.0 | 运行 `pde` CLI 与离线工具链 |
| Python 3 | ≥ 3.8（可选） | 3.13.2 | 仅用于 UI UX Pro Max 离线检索；缺失时自动降级 |
| Google Chrome / Chromium | 任意近期版本（可选但建议） | Chrome 159 | `pde review` 真实截图；缺失时降级为静态 HTML 检查 |
| Git | ≥ 2.0 | 2.50.1 | 仓库版本管理 |
| Agent 客户端 | 可选 | Claude Code 2.1.220、Codex App/CLI 0.178、OpenCode 桌面、ZCode | 未安装的客户端只生成适配器定义；Codex 在本机通过 `adapters.disabled` 停用 |

## 2. 安装（当前已完成）

引擎默认位置 `~/personal-design-engine`，可用 `PDE_HOME` 指定其他目录：

```bash
# 如从仓库重新安装到自定义位置：
git clone <repo> "${PDE_HOME:-$HOME/personal-design-engine}"
cd "${PDE_HOME:-$HOME/personal-design-engine}"
(cd vendor/toolchain && npm install --ignore-scripts --no-audit --no-fund)
./bin/pde sync          # 仅注册当前机器已检测到的 Agent 客户端
./bin/pde doctor        # 自检
```

### 让 `pde` 全局可用（已完成）

```bash
ln -s "$HOME/personal-design-engine/bin/pde" "$HOME/.local/bin/pde"   # macOS/Linux，~/.local/bin 已在 PATH
# 或写入 shell 配置：
export PDE_HOME="$HOME/personal-design-engine"
export PATH="$PDE_HOME/bin:$PATH"
```

Windows PowerShell：

```powershell
$env:PDE_HOME = "$HOME\personal-design-engine"
$env:Path = "$PDE_HOME\bin;$env:Path"
```

## 3. 全局注册（已执行）

```bash
pde sync                 # 幂等；检测到 claude-code / codex / cursor / opencode 时注册
pde sync --all           # 包括未检测到的客户端（不建议，除非你稍后安装）
pde sync --adapter claude-code,codex --method copy   # Windows 无符号链接权限时
```

注册内容：

| 客户端 | Skill 目录（符号链接 → PDE Skill） | 全局指令（托管区块） |
|---|---|---|
| Claude Code | `~/.claude/skills/personal-design-engine` | `~/.claude/CLAUDE.md` |
| Codex CLI/App | `~/.agents/skills/personal-design-engine`（仅在未停用时） | `~/.codex/AGENTS.md` |
| OpenCode | `~/.config/opencode/skills/personal-design-engine` | `~/.config/opencode/AGENTS.md` |
| ZCode | `~/.zcode/skills/personal-design-engine` | 无全局托管区块 |
| Cursor | `~/.cursor/skills/personal-design-engine` | 无标准全局文件（见 `docs/project-integration.md` 的 Cursor User Rules） |
| Gemini CLI | 未安装；定义就绪：`~/.gemini/skills/…` | `~/.gemini/GEMINI.md` |
| GitHub Copilot | 未安装；定义就绪：`~/.copilot/skills/…` | 无统一全局文件 |
| 通用 AGENTS.md | — | `adapters/generic/global-instructions.block.md` |

> 所有写入前自动备份到 `~/.pde/backups/`；仅修改 `<!-- PDE:BEGIN … -->` 到 `<!-- PDE:END -->` 之间的内容。
>
> 机器级停用：在 `config/local.yaml` 写 `adapters:\n>   disabled: [codex]`。被停用的客户端不会注册；若之前注册过，`pde sync` 会清理其 Skill 链接与 `PDE` 托管区块并在输出中标记 `disabled`。

## 4. 项目接入（可选但推荐）

```bash
cd /path/to/your-project
pde init --product-type dashboard --template none
# 或指定模板：
pde init --template vercel       # 从 134 参考包选取初始 DESIGN.md（需适配，不是最终方案）
pde init --product-type marketing --framework React --ui-library antd --style "dense, neutral"
```

生成：

```
your-project/
├── .pde/
│   ├── config.yaml          # 产品类型、技术栈、设计风格、规范路径、审查模式、运行命令、测试入口、截图目录、引擎版本
│   ├── preferences.yaml     # 项目级偏好覆盖（不修改全局偏好）
│   ├── decisions/0001-init.json
│   ├── reviews/             # pde review 输出
│   └── screenshots/         # 基线
└── DESIGN.md                # 项目设计规范（若已存在则不覆盖）
```

**未初始化的项目也可以被全局 Agent 发现**（Skill 是全局的）；`init` 只用于保存项目特有资产与可复现配置。不要把整份全局知识库复制进项目。

## 5. 验证安装

```bash
pde --version
pde doctor
pde validate-skill
pde status --json
pde search "developer tool dashboard" --design-system --format markdown
pde parse "美化登录页面" --json
cd your-project && pde review <url|file>
```

## 6. 首次使用建议

1. 在一个已有项目运行 `pde status` 和 `pde review http://localhost:PORT`，查看基线报告与截图。
2. 运行 `pde baseline save http://localhost:PORT` 保存当前已认可 UI 的基线（仅确认过的 UI）。
3. 按需运行 `pde learn add ...` 记录你真正认可的偏好，或让 Agent 在对话确认后写入（见 `docs/taste-calibration.md`）。
4. 在任意项目的 Agent 对话里直接提出 UI 需求，例如“按 PDE Standard 流程重构这个设置页，并给出截图审查结果”。

## 7. 离线 / 无浏览器 / 无视觉模型

- 全部核心文件都在本地，`pde review` 对本地 HTML 文件无需网络。
- 无 Chrome：`pde review` 返回 `visual_mode: static_checks_only` 与 `no-visual-evidence`，不会假装已截图；安装 Chrome 或设置 `PDE_BROWSER_PATH` / `--executable` 后恢复。
- 无视觉模型：报告只填客观分数，信息层级/交互效率/视觉质感保持 `待视觉/人工补全`，verdict 为 `needs_visual_review`，不会误报 `pass`。
- 无 Python：`pde search --design-system` 返回 `degraded: true`，本地 Markdown 知识与参考包仍可用。

## 8. 常见问题

| 问题 | 处理 |
|---|---|
| `pde: command not found` | 使用 `~/personal-design-engine/bin/pde` 或把 `bin/` 加入 PATH |
| Claude Code 没看到 Skill | 重启/新会话，或 `/reload-skills`；确认 `~/.claude/skills/personal-design-engine/SKILL.md` 可读 |
| Codex 没看到 Skill | 检查 `config/local.yaml` 是否将其停用（`adapters.disabled`）；未停用时确认 `~/.agents/skills/personal-design-engine/SKILL.md`，使用 `/skills` 或 `$personal-design-engine` |
| 切换客户端注册 | 修改 `config/local.yaml` 的 `adapters.disabled` 后重新 `pde sync`（停用会自动清理旧注册） |
| 浏览器找不到 | 设置 `PDE_BROWSER_PATH=/path/to/chrome` 或 `--executable` |
| 报告说 `needs_visual_review` | 说明客观项已通过但主观维度待确认；把带截图路径的视觉发现通过 `--visual-findings` 传入，或人工确认 |
| 更新后异常 | `pde rollback` |
| 卸载全局注册 | `pde uninstall --yes`（保留引擎仓库与偏好） |
