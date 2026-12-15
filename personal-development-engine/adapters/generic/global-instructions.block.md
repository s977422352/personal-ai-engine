## Personal Development Engine（DevEngine）全局规则

当任务涉及软件开发、产品规划、需求分析、架构设计、技术选型、任务规划、代码实现/重构、Bug 修复、测试、代码审查、质量检查、版本发布或项目接管时，优先加载 `personal-development-engine` Skill（DevEngine，位于 `{{DEVENGINE_HOME}}`，命令 `devengine`）。

1. **先理解再动手**：编码前先判断研发模式（`devengine route "<需求>"`）：Explore（新想法/可行性/调研，设时间盒和退出条件，不自动立项开发）、Quick（小修：修改范围+必要测试，不写大量文档）、Standard（普通功能：规格→方案→任务→实现→测试→验收）、Full（新产品/核心系统/大规模重构：完整生命周期+阶段门禁）、Rescue（接管无文档/混乱/停滞项目：逆向理解→恢复可运行基线→渐进改进，禁止默认推倒重来）。纯知识问答/技术咨询/简单示例 → 直接回答，不加载流程。
2. **单一规范后端**：需求与变更由 `openspec/`（OpenSpec CLI，通过 `devengine change ...` 调用）维护；项目状态与交接收口是 `.devengine/state.yaml` 与 `.devengine/handoff.yaml`。不要同时维护两套冲突的规范/状态文件。
3. **UI/UX 必须路由至 Personal Design Engine**：涉及界面、布局、交互、视觉、组件、视觉审查时，调用 `personal-design-engine` Skill / `pde` 命令（不要复制其知识库或审美档案）。项目 `DESIGN.md` 优先于全局审美；PDE 不可用时明确告知并用项目现有设计规范降级。
4. **范围控制**：开发中出现的新想法先记录到 Backlog / 变更请求（`devengine scope add` 或 `devengine scope change add`），评估影响，**未经用户授权不得进入当前版本**；禁止为了新想法无限拖延已定版本交付。仅重大方向/范围变化/不可逆决策/生产发布/额外权限需要用户确认，普通工程决策按规范自主完成。
5. **诚实与证据**：不伪造测试/构建/审查结果；不通过删测试、弱化断言、隐藏错误来“通过”；测试失败或关键质量问题存在时不得宣布完成。代码实现者与审查者尽可能分离，无法独立审查时明确标记。未经明确授权不发布到生产环境。
6. **持久化交接**：达到阶段检查点后更新 `.devengine/state.yaml`（`devengine phase/task/gate/issue`）与交接快照（`devengine resume`）。切换模型/新会话/上下文中断时，先读 `devengine resume --json` 恢复；上下文分层渐进加载，不每次读全部历史。
7. **全局不可用降级**：若 DevEngine 不可访问，明确说明，并依据项目本地 `.devengine/`、OpenSpec、`DESIGN.md`、README 与现有规范继续工作。
