# 更新、备份、回滚与卸载

## 1. 版本与依赖
- DevEngine 是独立 Git 仓库（`~/personal-development-engine`，可用 `DEVENGINE_HOME` 移动）；`VERSION` + `CHANGELOG.md`（SemVer）。
- 第三方仅 vendored `@fission-ai/openspec@2.4.1`（MIT，精确版本 + `vendor/tools/package-lock.json` integrity）；所有记录在 `config/dependency-lock.json`。
- 机器状态在 `~/.devengine/`（`DEVENGINE_STATE_DIR` 可覆盖）；项目状态在 `<project>/.devengine/`。

## 2. 备份
| 时机 | 位置 | 内容 |
|---|---|---|
| `devengine sync` 修改已有全局文件 | `~/.devengine/backups/instructions/<相对路径编码>.<ts>.bak` | 修改前原文（路径限定命名，避免同名 `AGENTS.md` 冲突） |
| `devengine update apply` | `~/.devengine/versions/<old>-<ts>/` | VERSION/CHANGELOG/skills/adapters/engines-design/knowledge/config 默认值与锁 |
| 个人知识/偏好 | `engines/knowledge/{store,preferences}.yaml` | 不随卸载删除；更新备份覆盖 |

## 3. 更新（默认不自动升级）
```bash
devengine update check
devengine update apply --target /path/to/new-version --yes   # 必须显式确认
devengine update list
```
流程：备份 → 复制候选树（保留 `vendor/tools/node_modules` 与 `.git`）→ `devengine doctor --json` 冒烟 → 失败提示回滚。日常也可 `git -C "$DEVENGINE_HOME" pull` 后手动 `npm install --ignore-scripts`（若锁变化）、`devengine validate-skill && devengine doctor && node tests/run-tests.js`。

## 4. 回滚
```bash
devengine rollback            # 最近一次 update apply 前的备份
devengine rollback 1.0.0      # 指定版本前缀
```
恢复受管文件并自动 doctor 冒烟。若新版本同时升级了 vendor 依赖，回滚后需按旧 lock 重装 `npm ci --ignore-scripts`。

## 5. 卸载
```bash
devengine uninstall --yes
devengine uninstall --yes --adapter codex,cursor
```
只移除 DevEngine 管理的 Skill 链接/副本与 `DEVENGINE:BEGIN/END` 托管区块（文件为空则删除，原文逐字节恢复）；**不触碰 PDE 的 `PDE:BEGIN/END` 区块、PDE Skill 链接、引擎仓库、OpenSpec 工具链与知识库**。PDE 区块与用户原有内容已测试逐字节保留。

## 5.1 机器级适配器停用

在 `config/local.yaml`（git-ignored）中设置：

```yaml
adapters:
  disabled: [codex]
```

- 被停用的适配器在 `devengine doctor/status` 中显示 `disabled`；`devengine sync` 跳过；
- 若此前已注册，`sync` 会清理该适配器的 DEVENGINE 托管区块与 Skill 链接（只清理指向 DevEngine 自身 source 的链接/副本）并备份修改前的指令文件；
- 其他客户端不受影响（OpenCode 已改用 `~/.config/opencode/skills`，ZCode 使用 `~/.zcode/skills`，不与 `~/.agents/skills` 共享）。

## 6. 已执行验证
- 测试 L：隔离 HOME 验证 sync×2 幂等、路径限定备份、用户原文前缀 + PDE 区块逐字节保留、settings.json 未改、uninstall 后恢复原始文件逐字节一致、copy 回退（Windows）可用。
- 测试 M：副本上 update apply 1.0.0→1.0.1-test 备份+doctor 冒烟 → rollback 1.0.0 → doctor 通过；无 `--yes` 被拒绝。
- 真实机器：`devengine sync` 后 PDE `pde doctor` 仍通过，PDE 区块哈希不变，PDE skill 链接仍指向 `~/personal-design-engine/skills/personal-design-engine`。
