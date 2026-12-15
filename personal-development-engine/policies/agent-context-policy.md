# Agent 上下文与交接策略

1. **全局规则优先**：先加载 `personal-development-engine` Skill（Tier 1）；涉及 UI/UX 时再加载 `personal-design-engine`（PDE）。
2. **不读全史**：每次会话/切换模型先用 `devengine resume --json` 获取结构化交接，按需下钻（Tier 2→5）。
3. **单一状态**：状态以 `.devengine/state.yaml` 为准，需求/任务以 OpenSpec 为准；不在对话总结之外仅凭聊天记忆推进。
4. **检查点刷新**：每个阶段/门禁/任务状态变化后更新状态并运行 `devengine resume`（同步 `AGENTS.md` 快照）。
5. **压力规则**：上下文压缩/任务中断/切换模型时，重新执行 `devengine resume --json` 并按 `next_action` 继续；若状态过期（warnings）先向用户确认。
6. **不泄露**：交接文件不包含密钥/令牌；`handoff.yaml` 可随仓库提交，敏感数据仅保留路径引用。
7. **非 UI 简单任务**：`devengine route` 判为 `skip` 或 `quick` 时，不加载完整知识库与不必要流程。
