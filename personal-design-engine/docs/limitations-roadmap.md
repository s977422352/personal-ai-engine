# 已知限制与后续优化路线

## 已知限制（截至 v1.1.1，2026-12-15）

### 1. Agent 实测状态
- **已实测发现并加载**：ZCode 本会话通过 `~/.agents/skills/personal-design-engine` 实际加载了 Skill（系统技能列表可见）；Claude Code、Cursor、OpenCode 的 Skill 目标路径与全局指令已写入并通过文件/符号链接存在性检查，但**未运行各客户端的对话式端到端调用实测**。
- **Codex**：本机全局 npm 包 `@openai/codex@0.145.0` 缺少平台可选依赖 `@openai/codex-darwin-arm64`，`codex --help` 均报错；因此 Codex 的适配器路径（`~/.agents/skills` + `~/.codex/AGENTS.md`）已按官方文档注册，但**运行调用标记为待验证**，未声称完成跨模型实测。
- **Gemini CLI / GitHub Copilot**：本机未安装客户端，仅生成适配器定义，未验证。
- 其余客户端（Cursor User Rules、Copilot 个人指令）没有统一全局文件，需要手动粘贴托管区块（见 `docs/project-integration.md`）。

### 2. 视觉主观评分
- `pde review` 自动覆盖客观可测维度（默认权重 60%：视觉一致性、空间与布局、字体与排版、响应式及边界状态、可访问性）；**信息层级、交互效率、视觉质感** 3 项（40% 权重）需视觉模型或用户基于截图评判。
- CLI 不内嵌视觉模型。`--visual-findings` 会强制校验 `evidence.screenshot` 路径，无证据的发现被拒绝并记入 `rejected_findings`；覆盖不足时 verdict 为 `needs_visual_review` 而不是 `pass`。因此单次自动结果通常是**部分评分**，不应被当成完整设计认证。
- 视觉主观项的自动审查仍需一个具备视觉能力的 Agent/模型读取截图并产出带证据 JSON；可继续演进为内置可选 `--vision-cmd` 接入本地/外部视觉模型（需授权与隐私考虑）。

### 3. 对照实验的边界
- 已完成的对照实验（`docs/evidence/experiment/`）使用同需求、同功能字段、可比体积的确定性手写 HTML 两个版本，并用同一 `pde review` 工具链审查，真实区分出 `fail/50 分`（2 门禁、43 axe 节点、15 条 Impeccable 反模式）与 `needs_visual_review/100 分（覆盖 60%）`。
- **该实验没有调用两次完整 LLM 生成会话**，因此 Token 消耗无法计量（记录为 N/A）；文件字节数（基线 4.7KB vs PDE 9.2KB）与审查耗时是结构代理。真正“同模型、同功能需求、同预算”的 Token 对照，需要在两个独立 Agent 会话中执行并记录 usage；建议后续补做。
- 对照实验的 PDE 页面本身仍是演示用静态 HTML（无 JS 交互），未覆盖真实业务交互与框架集成。

### 4. 平台与运行时
- 截图为 headless Chrome，仅验证 Web 渲染；**桌面壳（Electron/Tauri/PyWebView/WebView2）与原生/移动应用的运行环境验证需在对应真实环境执行**，PDE 文档与 Skill 已明确禁止把浏览器通过等同于桌面通过，但当前 CLI 尚未内置桌面壳自动化。
- 浏览器仅支持 Chromium 系；Firefox/WebKit 截图未支持。
- Windows 仅通过 `bin/pde.cmd`、copy 模式与路径逻辑设计覆盖，**未在 Windows 实机运行测试**；Linux 同理（路径/命令已兼容，但未实测）。
- 未实现静态资源本地服务器；审查本地项目需要用户自行启动 dev server 或直接审查构建后的 HTML 文件。

### 5. 既有第三方 Skill 与配置
- 本机 `~/.agents/skills/ui-ux-pro-max` 是旧版本（SKILL.md 描述 67 风格，而上游 v2.15.0 为 80 风格/194 产品画像）。PDE **未覆盖**它，而是 vendor 了自己的 v2.15.0 副本通过 `pde search` 调用。用户如需升级原独立 Skill，可自行 `npx ui-ux-pro-max-cli@latest init --ai claude`（PDE 未执行）。
- 本机 `~/.agents/skills/` 还存在 `ui-styling`、`design-system`、`design` 等设计类 Skill；PDE 的 SKILL.md 通过“PDE 统一工作流优先、第三方组件库/设计系统参考按需查阅”的路由减少冲突，但未卸载或改写它们。

### 6. 知识覆盖
- UI UX Pro Max / awesome-design-md 的覆盖依赖上游数据快照（2026-12-15）；不包含专门的中文排版规范深度库（当前 `knowledge/typography` 含基础 CJK 提示）。
- 默认模板 `templates/DESIGN.md` 是中性起点，不是针对某类产品的最优方案；产品级设计应在 Full/Standard 流程中按研究结果定制。

## 后续优化路线（优先级排序）

### P1（近期，低成本高收益）
1. **真实跨客户端与跨模型实测**：修复本机 Codex 原生依赖（`npm install -g @openai/codex@latest`）或在可用机器上，完成 Claude Code / Codex / Cursor / Gemini 的对话式“提出 UI 需求 → 自动加载 PDE Skill → 执行工作流 → pde review”实测记录。
2. **端到端 Token 对照实验**：同模型、同需求分别在“无 PDE”和“有 PDE”会话中生成并实测，记录 usage、耗时、审查分数与截图。
3. **视觉发现辅助工具**：提供 `pde review --findings-template` 生成待填 JSON（含截图路径清单），方便视觉模型/用户快速产出证据化主观审查。
4. **Windows/Linux 实机测试**：在 CI 或 VM 中运行 `node tests/run-tests.js` 与 `pde sync --method copy`。

### P2（中期，增强体验）
5. **Vite/Next 本地预览自动启动**：根据 `.pde/config.yaml run_command` 启动/等待/停止 dev server，自动执行多页面（路由清单）审查。
6. **桌面壳验证脚本**：为 Electron/Tauri/PyWebView 提供窗口尺寸/DPI/系统字体检查清单与截图辅助；可选接入桌面自动化工具。
7. **多页/多组件 Storybook 审查**：支持一次审查多个 URL/路由并汇总项目级仪表盘。
8. **DESIGN.md ⇄ tokens 双向检查**：对比 CSS 变量/theme 文件与 DESIGN.md 实际使用偏差（例如未定义 token 的硬编码色值）。
9. **审美校准向导增强**：从 `preferences/approved-designs` 截图提取色彩/密度特征（本地图像统计）作为候选偏好建议，仍需用户确认。
10. **中文排版知识增强**：CJK 标点挤压、字重层级、混排行高与常见字体栈补充。

### P3（探索）
11. 评估 Open Design / Penpot / OpenPencil 是否在特定场景（矢量设计稿、交互原型、团队评审）值得集成（当前判断：重型、服务依赖或与 CLI 工作流重叠）。
12. 可选视觉模型回调（本地 Ollama/LM Studio 或用户配置的 API key）自动生成 `--visual-findings`，默认关闭且不上传截图。
13. MCP server 形态包装（将 `pde search/review/learn` 暴露为 MCP tools），供只支持 MCP 而不支持 CLI 的客户端。
14. 个人偏好与团队共享分离工作流（`preferences/` 独立私仓/加密备份）。
