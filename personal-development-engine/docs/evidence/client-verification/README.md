# 真实客户端会话验证记录（2026-12-15）

环境：macOS 27.3 arm64。验证方式：在隔离临时项目 `/tmp/pai-client-test/*` 中以非交互模式启动真实客户端会话，检查是否加载 DevEngine/PDE Skill、是否按模式路由、是否生成不必要流程。未修改任何真实业务项目。

| 客户端 | 可执行/登录 | 非交互尝试 | 结果 | 说明 |
|---|---|---|---|---|
| **ZCode**（当前会话） | 可执行（ZCode 4.2.0） | 本会话自身 | ✅ 已实际加载 `personal-design-engine` 与 `personal-development-engine`（系统技能列表可见） | 仅证明 Skill 发现+加载；对话式触发由当前会话本身承担 |
| **Codex CLI** | ✅ 已恢复：npm 包缺原生可选依赖 → 用户目录安装 `@openai/codex@0.177.4` 到 `~/.local/pai-tools/`，`codex --version` 正常；`codex login status`: Logged in using ChatGPT | `codex exec --ephemeral --skip-git-repo-check --sandbox read-only -C <tmp> "<prompt>" --json` | ⚠️ 会话已启动并产出 JSONL（thread.started → turn.started → item.completed = 用法/用量限制错误 → turn.failed） | 真实阻断原因：`You've hit your usage limit ... try again at 7:07 PM`（账户配额，非配置问题）；另 marketplace `role-specific-plugins` 校验告警。**未获得模型回复，不能声明 Codex 端到端验证通过** |
| **Claude Code** | ✅ `claude 2.1.220` 可执行 | `claude -p "..." --output-format json --permission-mode plan` | ⚠️ 会话已初始化（system/init 显示工具列表含 Skill、session_id 正常），但 API 返回 `503 server_error` 并重试 10 次后失败 | 阻断原因：当前 `ANTHROPIC_BASE_URL`（第三方网关 anyrouter.top）返回 503；未获得模型回复，**不能声明端到端验证通过** |
| **Cursor** | ❌ 仅配置目录，无 `Cursor.app` / `cursor-agent` CLI | — | ⏳ 待验证（未安装可执行客户端） | Skill 链接 `~/.cursor/skills/personal-development-engine` 已写入（文件级） |
| **OpenCode** | ❌ 仅有桌面 app，无 PATH CLI | — | ⏳ 待验证（未安装 CLI 可执行） | `~/.agents/skills` 共享链接已写入（文件级） |
| **Gemini CLI** | ❌ 未安装 | — | ⏳ 待验证 | 适配器定义与 `pde sync`/`devengine sync` 支持就绪 |
| **GitHub Copilot** | ❌ 未安装 | — | ⏳ 待验证 | 同上 |

## 代理/代码级可验证部分（不完全等于真实客户端，但证明契约与文件级发现）

- `devengine route` 对 6 类需求的真实输出（A–J 场景测试通过）：explore/quick/standard/full/rescue/skip 与 UI 委派 PDE。
- 全局 Skill 链接 + 托管区块（PDE/DevEngine）逐字节验证；`pde doctor`/`devengine doctor` 通过。
- 以上测试明确标记为 **CLI 级 / 文件级**，不当作客户端运行态通过。

## 结论

- 真实客户端中仅 **ZCode 本会话**完成了“Skill 被发现并加载”。
- Codex 与 Claude Code 已具备可执行环境与会话启动能力，但本轮分别被**账户用量限制**与**第三方 API 503** 阻断，未完成真实模型回复验证。
- 其余客户端未安装可执行程序，标记待验证。
