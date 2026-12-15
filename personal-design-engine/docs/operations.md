# 版本更新、备份、回滚与卸载说明

## 1. 版本与仓库

- PDE 本身是一个独立 Git 仓库（`~/personal-design-engine`，可用 `PDE_HOME` 移动），版本号在 `VERSION`，变更记录在 `CHANGELOG.md`（Keep a Changelog + SemVer）。
- 第三方依赖精确锁定在 `config/dependency-lock.json`（来源仓库、版本、commit、许可证、用途）与 `vendor/toolchain/package-lock.json`（npm integrity 哈希）。
- 运行时机器状态（适配器链接状态、备份、更新历史）在 `~/.pde/`（可用 `PDE_STATE_DIR` 覆盖），不进入仓库。

## 2. 备份什么

| 时机 | 备份位置 | 内容 |
|---|---|---|
| `pde sync` 修改已有全局配置文件 | `~/.pde/backups/instructions/<file>.<ts>.bak` | 修改前的原始文件（首次同步时有 `~/.codex/AGENTS.md` 备份） |
| `pde mcp install` 修改 MCP 配置 | `~/.pde/backups/mcp/` | 修改前 JSON/TOML |
| `pde update apply` | `~/.pde/versions/<old-version>-<timestamp>/` | `VERSION`、`CHANGELOG.md`、`skills/personal-design-engine/`、`adapters/`、`config/defaults.yaml`、`config/dependency-lock.json` |

**个人偏好数据**（`preferences/taste-profile.yaml`、`personal-taste.md` 与示例目录）不随更新/卸载删除；请自行纳入私有 Git 或备份。

## 3. 更新机制

默认**不执行**未经用户确认的自动升级。

```bash
# 1）检查：只读，展示当前版本、CHANGELOG 摘要；可读取上游 release manifest JSON 做对比
pde update check
pde update check --from-release /path/to/release.json

# 2）查看已有备份
pde update list

# 3）应用更新（必须显式 --yes；--target 指向新版本目录或已拉取的候选版本）
pde update apply --target /path/to/pde-new-version --yes
```

`update apply` 流程：
1. 备份当前受管文件到 `~/.pde/versions/<old>-<ts>/`；
2. 复制候选树（保留 `vendor/toolchain/node_modules` 与个人 preferences 目录）；
3. 运行 `pde doctor --json` 冒烟测试 → 记录 `~/.pde/versions/last-update.json`；
4. 若冒烟失败：退出码 1 并提示执行 `pde rollback`。

> 正常升级建议：`git -C "$PDE_HOME" pull` 更新仓库源码 → 重新 `npm install --ignore-scripts`（若 lock 变化）→ `pde validate-skill && pde doctor && node tests/run-tests.js`。上述 `pde update apply` 是离线/目录式更新与可测试的备份冒烟回滚机制，适用于测试环境或自建 release 包。

## 4. 回滚

```bash
pde rollback                 # 恢复到最近一次 update apply 前的备份
pde rollback 1.0.0           # 恢复到指定备份（版本号或目录名前缀匹配）
```

回滚恢复 `VERSION`、`CHANGELOG`、`skills/`、`adapters/`、`config/defaults.yaml`、`config/dependency-lock.json`，随后自动运行 `pde doctor` 冒烟；失败返回非零。
（如回滚的是验证过的新版本本身存在问题，请从备份目录手动恢复并检查 doctor 输出。）

> `pde update` 的备份仅覆盖受管文件，不包含 `vendor/toolchain/node_modules`；如果新版本同时升级了 vendor 依赖，回滚后若 `pde doctor` 失败，请按旧 `package-lock.json` 重新 `npm ci --ignore-scripts`。

## 5. 卸载

```bash
pde uninstall --yes              # 必须显式确认
pde uninstall --yes --remove-mcp # 同时移除 PDE 写入的可选 MCP 配置块
pde uninstall --yes --adapter codex,cursor   # 只卸载指定适配器
```

卸载动作：
1. 移除由 PDE 创建并记录在 `~/.pde/adapters.json` 中的 Skill 符号链接/副本（**不会**删除非 PDE 管理的目录）；
2. 从各客户端全局指令文件中删除 `<!-- PDE:BEGIN … --> … <!-- PDE:END -->` 托管区块；若删除后文件为空则移除该文件（例如 `~/.claude/CLAUDE.md`）；若文件原有内容会完整恢复（已测试与原文逐字节一致）；
3. 清空适配器状态；
4. **保留**引擎仓库 `~/personal-design-engine`、全局个人偏好及备份；如需彻底删除请手动移除（确认后再执行）。

## 5.1 机器级适配器停用

在 `config/local.yaml`（git-ignored）中设置：

```yaml
adapters:
  disabled: [codex]
```

- 被停用的适配器在 `pde doctor/status/list` 中显示 `disabled`，`pde sync` 跳过、`pde mcp install` 跳过；
- 若此前已注册，`sync` 会清理该适配器对应的 PDE 托管区块与 Skill 链接（只清理指向 PDE 自身 source 的链接/副本），并备份修改前的指令文件；
- 其他客户端不受影响（OpenCode 已改用 `~/.config/opencode/skills`，ZCode 使用 `~/.zcode/skills`，不与 `~/.agents/skills` 共享）。

## 6. 已执行的备份/恢复验证

- 首次 `pde sync` 备份了原始 `~/.codex/AGENTS.md`（保留其原文于托管区块之前）；
- 测试项 7/8/12 在隔离 HOME 中验证：备份内容 == 原文、二次 sync 幂等、uninstall 后原文逐字节恢复且 PDE 创建的 `CLAUDE.md` 被清理、copy 模式（Windows 回退）可用；
- 测试项 11 在仓库副本中验证：`update apply` 生成备份 → 更新到 `1.0.1-test` → doctor 冒烟通过 → `rollback` 恢复 `1.0.0` → doctor 通过；
- 测试项 15 验证：基线 `save` 成功、无 `--approve` 的 `update` 被拒绝、相同页面 `diff` 全为 `identical`、`--approve` 后更新成功。

## 7. 其他维护命令

```bash
pde sync              # 幂等重新注册（新增客户端后运行）
pde doctor            # 健康检查
pde validate-skill    # Skill 格式校验
pde status --json     # 当前状态
```
