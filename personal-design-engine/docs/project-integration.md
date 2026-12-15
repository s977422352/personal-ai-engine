# 项目接入指南

## 1. 最小接入（无需初始化）

全局 Skill 已注册后，在任意项目里向 Agent 提 UI 需求即可触发。`pde init` **不是发现前提**。当你的团队或仓库需要可复现配置时再初始化。

## 2. 初始化项目级资产

```bash
cd <project>
pde init
# 可选参数：
pde init --product-type dashboard        # auto | dashboard | marketing | desktop | mobile | developer-tool | docs | e-commerce | web
pde init --template vercel               # 从 134 份参考包选择初始 DESIGN.md；none 使用标准模板
pde init --framework React --ui-library antd --style "dense, neutral"
pde init --review-mode standard          # quick | standard | full
pde init --run-command "pnpm dev" --test-entry "pnpm test"
pde init --screenshots-dir ".pde/screenshots"
pde init --force                         # 覆盖已有 .pde/config.yaml（谨慎）
```

生成文件：

```
.pde/config.yaml            # 项目级配置（单一来源）
.pde/preferences.yaml       # 项目级偏好覆盖（可选）
.pde/decisions/0001-init.json
.pde/reviews/               # 审查运行输出
.pde/screenshots/           # 截图基线
DESIGN.md                   # 项目设计规范（已存在则不覆盖）
```

`.pde/config.yaml` 字段：

| 字段 | 说明 |
|---|---|
| `product_type` | 产品类型；`resolved_product_type` 为扫描推断结果 |
| `stack` | 自动识别的技术栈框架/UI 库/样式/桌面壳/包管理器 |
| `design_spec` | 设计规范路径，默认 `DESIGN.md` |
| `design_reference` | 参考包名（来自 134 参考） |
| `design_style` | 设计风格描述 |
| `review.mode` / `review.quality_target` / `review.weights` | 审查模式、目标分与权重覆盖 |
| `run_command` | 项目启动/运行命令（供 Agent 启动 dev server 做截图审查） |
| `test_entries` | 测试入口列表 |
| `screenshots_dir` | 截图/基线目录 |
| `pde_version` | 初始化时的引擎版本 |
| `preference_overrides` | 项目级偏好覆盖文件路径 |

## 3. 编写项目 DESIGN.md（或复用已有规范）

- 已有 `DESIGN.md`：**增量完善**，不要另起一套。先跑 `pde review` 让 `designmd lint` 检查格式。
- 从模板生成：`pde init` 未发现 DESIGN.md 时写入 `templates/DESIGN.md`（含 YAML tokens + 中文规范说明）。
- 从参考包开始：`pde init --template linear.app`（从 `pde list refs` 选择），然后**必须适配**：改项目名、替换品牌专属字体/渐变、校验对比度、删除无关内容。
- 重复创建后跑 `node "$PDE_HOME/vendor/toolchain/node_modules/@google/design.md/dist/index.js" lint DESIGN.md`，确保 0 errors。

## 4. 运行命令、测试入口与截图目录

- 在 `.pde/config.yaml` 配置 `run_command`（如 `pnpm dev`）与 `test_entries`，Agent 据此启动服务与回归测试。
- 截图默认存 `.pde/screenshots/`，审查报告存 `.pde/reviews/run-*/`。是否提交到仓库由你决定：通常提交 `DESIGN.md`、`.pde/config.yaml`、`.pde/decisions/`、`.pde/screenshots/baseline/`；`.pde/reviews/` 可加入 `.gitignore`。

## 5. 团队共享项目 / 远程机器 / 云端 Agent

**不要假设其他设备能访问你的 HOME 目录。** 两种推荐方案：

### 方案 A：每人本机安装 PDE（私有资产留在本机）

1. 仓库提交 `.pde/config.yaml`、`DESIGN.md`、`.pde/acceptance-criteria.md`、`.pde/decisions/`（不含私人偏好与个人截图）。
2. 在项目 `AGENTS.md` 加入 `adapters/generic/project-AGENTS.snippet.md` 的片段（说明设计规范权威来源与验证命令）。
3. 团队成员各自安装 PDE（或至少能读取 `DESIGN.md` 与 `AGENTS.md`），运行 `pde sync` 注册全局 Skill。
4. 若团队成员没有安装 PDE，Agent 根据 `AGENTS.md` + `DESIGN.md` 仍可工作（降级方案）。

### 方案 B：项目自带精简引导（适合云端/远程 Agent 无法装全局工具）

将以下内容放入仓库（不要复制整个全局知识库）：
- `DESIGN.md`（设计规范唯一来源）
- `.pde/config.yaml`（含 `pde_version`、运行命令、测试入口）
- `.pde/acceptance-criteria.md`（验收清单）
- `docs/pde-bootstrap.md` 或 `AGENTS.md` 中的片段：说明如何获取 PDE（例如团队内部镜像 / 项目子模块指向 PDE 仓库的 `skills/personal-design-engine` 与 `templates/`），以及在没有 PDE 时按 `DESIGN.md` 降级。
- 可选：把 `skills/personal-design-engine/` 作为 git submodule 或只读镜像放到项目 `.agents/skills/`（此时该项目内会有 Skill 副本，需在 PR 中同步版本；仅在无法全局安装时使用）。

## 6. 各客户端额外说明

### Claude Code
- 个人 Skill 自动发现：`~/.claude/skills/personal-design-engine`（已符号链接）。
- 全局规则：`~/.claude/CLAUDE.md` 中的 PDE 托管区块。
- 项目级：`.claude/skills` 可用但无需；`.claude/CLAUDE.md` 可引用 `DESIGN.md`。

### OpenAI Codex CLI / App
- 用户级 Skill：`~/.agents/skills/personal-design-engine`；全局规则：`~/.codex/AGENTS.md` 托管区块。
- **本机默认停用**：`config/local.yaml` 的 `adapters: { disabled: [codex] }`。停用后 `pde sync` 会跳过 Codex 并清理已写入的链接/区块，不会向 Codex 注入。
- Codex 初始 Skill 列表在部分版本可能只显示名称/位置；使用 `/skills` 或 `$personal-design-engine` 可显式调用。若模型未自动触发，提需求时加一句“使用 personal-design-engine Skill”。

### Cursor
- 用户 Skill：`~/.cursor/skills/personal-design-engine`（已符号链接）。
- **全局规则**：Cursor 的 User Rules 存在应用设置中（Settings → Rules），没有 `~/.cursor/AGENTS.md` 标准文件。请打开 Cursor 设置，把 `adapters/generic/global-instructions.block.md` 的内容粘贴进 User Rules（CJK 可直接粘贴）。
- 项目级：提交 `AGENTS.md`（含 `adapters/generic/project-AGENTS.snippet.md`）与 `DESIGN.md`。

### OpenCode
- 用户 Skill：`~/.config/opencode/skills/personal-design-engine`（独立目录，不再写入共享的 `~/.agents/skills`）；全局规则在 `~/.config/opencode/AGENTS.md` 的 PDE 托管区块。

### Gemini CLI / GitHub Copilot（本机未安装）
- Gemini：`pde sync --adapter gemini` 会创建 `~/.gemini/skills/…` 与 `~/.gemini/GEMINI.md` 托管区块。
- Copilot：个人 Skill 目录 `~/.copilot/skills`；全局自定义指令没有统一文件，可在设置中粘贴通用区块；仓库用 `.github/copilot-instructions.md` + `AGENTS.md`。

### ZCode / 其他兼容 Agent Skills 客户端
- ZCode 用户 Skill：`~/.zcode/skills/personal-design-engine`（已注册并由本会话加载）。
- 其他兼容客户端可通过 `~/.agents/skills`（未停用对应适配器时）或 `adapters/generic` 接入。

## 7. 接入后的验证清单

```bash
cd <project>
pde status --json                 # 确认识别项目、栈、规范路径
pde review .or-url --json         # 首次审查，确认截图/axe/评分流程
pde baseline save <target>        # 仅对已确认 UI 建基线
```

- 在 Agent 会话中检查它能引用 `DESIGN.md`、运行 `pde review`，且在纯后端任务中不启动设计工作流。
