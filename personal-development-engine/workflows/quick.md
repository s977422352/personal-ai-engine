# Workflow: Quick Mode（小型功能 / 简单 Bug / 局部修改）

适用：小 bug、文案/样式小修、局部调整、单点小功能。**不生成 PRD、架构文档或任务清单。**

## 步骤
1. **明确修改范围**：一句话说明“只改哪里、不改什么”；读取相关文件与项目 `DESIGN.md`（如涉及 UI）。
2. **实现**：最小 diff，优先复用现有代码与组件；不顺手重构、不加无关优化、不改变接口契约。
3. **必要测试**：运行相关单测或最小复现验证；UI 改动按 PDE Quick：截图/测试 + 简要审查（`devengine review --ui <url|file>` 或 `pde review`）。
4. **更新状态**：`devengine task <id> --status done --note "..."`（如无 change 可省略）；必要时 `devengine issue known_issues "..."`。
5. **汇报**：改了什么、验证证据、未验证项。

## 边界
- 修复过程中发现新需求/扩展想法 → `devengine scope add "..." --bucket next`，不直接开发。
- 修复影响多个模块或需要架构变化 → 告知用户并建议升级为 Standard。
- **不得**因为“顺便”扩大范围或删减测试。
