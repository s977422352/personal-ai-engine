# Workflow: Release / Delivery（Phase 9–10）

仅适用于 Standard/Full/Rescue 的交付阶段；Quick 通常不需要。**未经明确授权不得发布到生产环境或影响真实用户/账户/费用。**

## 1. 发布前门禁（G6）
- G5 已通过（测试、质量、UI 审查证据在案）；阻塞项清零。
- 填写 `templates/RELEASE-CHECKLIST.md`（复制到 `docs/release/RELEASE.md`）：
  - 版本号（语义化）、构建流程、安装包/制品、`CHANGELOG`
  - 配置迁移、数据库迁移（向前/回滚）
  - 发布验证步骤、用户文档/README 更新
  - 回滚方案、监控/日志策略
- `devengine gate G6 passed --evidence "checklist path" --note "..."`

## 2. 发布执行
- 发布/部署/推送制品到生产、发送对外消息、产生费用 → **先向用户确认具体对象与范围**。
- 记录发布的 commit/tag、构建产物校验、实际验证结果；不虚构成功。
- 失败时使用回滚方案，并在 `devengine issue known_issues` 记录。

## 3. 反馈与复盘（G7）
```bash
devengine gate G7 passed --evidence "feedback/metrics/retro" --note "..."
```
- 记录到 `docs/release/RETROSPECTIVE.md`：真实用户反馈、核心指标变化、未解决问题、技术债、研发错误复盘、有效决策、导致返工的方法、无价值功能、下一版优先级。
- 用 `devengine scope` 更新 backlog / 下一版本范围。
- 可复用且已验证的教训：`devengine learn add ... --status verified --evidence "..."`；仅验证且通用的才 `devengine learn promote`。
- **开发完成 ≠ 产品验证成功**：没有真实反馈/指标时不要声称已获商业验证。
