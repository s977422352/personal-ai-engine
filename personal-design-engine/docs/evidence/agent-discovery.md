# Agent 全局发现证据（2026-12-15）

## Skill 校验
✔ Skill 校验通过：<PDE_HOME>/skills/personal-design-engine/SKILL.md（name=personal-design-engine，description 762/1024 字符）

## pde doctor
PDE Doctor v1.0.0 · <PDE_HOME>
  ✔ skill-frontmatter: 0 error(s), 0 warning(s)
  ✔ core-files: 10 required files present
  ✔ dependency-lock: 10 dependencies locked
  ✔ knowledge-ui-ux-pro-max: vendored v2.15.0
  ✔ knowledge-design-refs: 134 DESIGN.md references
  ✔ node: node v22.20.0 (require >=18)
  ✔ visual-playwright-core: vendored playwright-core 1.66.0
  ✔ visual-browser: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
  ✔ visual-axe-core: vendored axe-core 4.14.1
  ✔ tool-impeccable: 4.13.16

Agent 适配器状态：
  - claude-code: detected · skill=symlink
  - codex: detected · skill=symlink
  - copilot: not installed · skill=未注册
  - cursor: detected · skill=symlink
  - gemini: not installed · skill=未注册
  - generic: not installed · skill=dir
  - opencode: detected · skill=symlink

核心检查全部通过（警告项为可选/降级能力）

## 全局符号链接
lrwxr-xr-x@ 1 <user>  staff  69 Dec 15 14:49 ~/.agents/skills/personal-design-engine -> <PDE_HOME>/skills/personal-design-engine
lrwxr-xr-x@ 1 <user>  staff  69 Dec 15 14:49 ~/.claude/skills/personal-design-engine -> <PDE_HOME>/skills/personal-design-engine
lrwxr-xr-x@ 1 <user>  staff  69 Dec 15 14:49 ~/.cursor/skills/personal-design-engine -> <PDE_HOME>/skills/personal-design-engine

## 全局指令托管区块（Codex ~/.codex/AGENTS.md 尾部）

<!-- PDE:BEGIN managed by personal-design-engine -->
## Personal Design Engine（PDE）全局规则

当任务涉及 UI/UX、前端界面、视觉设计、布局、交互、组件或设计审查时，优先查找并加载 `personal-design-engine` Skill（PDE，安装位置通常为 `<PDE_HOME>`，可通过 `pde` 命令或 `$PDE_HOME/bin/pde` 调用）。

1. **先识别再动手**：修改 UI 代码前，先识别当前项目的技术栈、已有设计规范（`DESIGN.md` / `.pde/`）、业务约束及用户偏好（`pde status`、`pde parse "<需求>"`），再按任务规模选择 Quick / Standard / Full 工作流。禁止跳过方案直接写代码（Quick 小修除外）。
2. **优先级**：用户当前明确指令 > 项目明确设计规范 > 个人已确认偏好 > PDE 通用默认风格。不得用全局偏好覆盖项目既有规范。
3. **不碰业务逻辑**：不得因使用 PDE 擅自修改业务逻辑、数据模型、权限控制、接口契约或引入不必要的框架迁移。视觉实现必须保留原有功能并覆盖加载/空/错误/禁用/长文本等状态。
4. **真实视觉验证**：完成 UI 修改后，按环境执行真实截图/测试（Web 优先 `pde review <url|file>` 或 Playwright；桌面/移动端还需在对应运行环境验证）。没有视觉证据时不得宣称视觉通过。
5. **非 UI 任务**：纯算法、后端、数据库、运维等不涉及界面的任务不加载完整设计知识库，不启动 PDE 工作流。
6. **降级**：如果 PDE 不可访问（目录缺失、命令不可用），明确告知用户，并使用项目现有设计规范作为降级方案，不得静默忽略或虚构已调用 PDE。
7. **偏好与隐私**：只有经过用户明确认可的视觉偏好才可写入全局个人审美档案（`pde learn add ... --status confirmed`）；项目特有规则留在项目内。不得把项目源码、截图、令牌或个人偏好上传第三方。
<!-- PDE:END -->

## 原始配置备份
-rw-r--r--@ 1 <user>  staff  933 Dec 15 14:49 ~/.pde/backups/instructions/AGENTS.md.2026-12-15T06-49-18-597Z.bak

## 适配器状态 ~/.pde/adapters.json
{
  "version": 1,
  "adapter_targets": {
    "claude-code": {
      "managed": true,
      "method": "symlink",
      "target": "~/.claude/skills/personal-design-engine",
      "updated_at": "2026-12-15T06:49:18.694Z"
    },
    "codex": {
      "managed": true,
      "method": "symlink",
      "target": "~/.agents/skills/personal-design-engine",
      "updated_at": "2026-12-15T06:49:18.700Z"
    },
    "cursor": {
      "managed": true,
      "method": "symlink",
      "target": "~/.cursor/skills/personal-design-engine",
      "updated_at": "2026-12-15T06:49:18.713Z"
    },
    "opencode": {
      "managed": true,
      "method": "symlink",
      "target": "~/.agents/skills/personal-design-engine",
      "updated_at": "2026-12-15T06:49:18.720Z"
    }
  },
  "instruction_files": {
    "claude-code": {
      "path": "~/.claude/CLAUDE.md",
      "managed": true,
      "updated_at": "2026-12-15T06:49:18.695Z"
    },
    "codex": {
      "path": "~/.codex/AGENTS.md",
      "managed": true,
      "updated_at": "2026-12-15T06:49:18.700Z"
    },
    "opencode": {
      "path": "~/.config/opencode/AGENTS.md",
      "managed": true,
      "updated_at": "2026-12-15T06:49:18.720Z"
    }
  },
  "last_sync": "2026-12-15T06:49:18.720Z"
}

## 客户端版本
claude: 2.1.220 (Claude Code)
node: v22.20.0
chrome: Google Chrome 159.0.8154.59 
codex npm package: 0.145.0
codex CLI invocation: file:///usr/local/lib/node_modules/@openai/codex/bin/codex.js:105

## 说明
- ZCode 在本会话的系统技能列表中实际加载了 personal-design-engine（来自 ~/.agents/skills/personal-design-engine/SKILL.md）。
- claude-code / cursor / opencode 目标路径已写入并验证可读；未在对应客户端会话内执行端到端对话调用实测。
- Codex 适配已注册；CLI 因本机 npm 包缺少原生可选依赖无法启动，运行态待验证。
- Gemini CLI / GitHub Copilot 未安装，仅适配器定义就绪。
