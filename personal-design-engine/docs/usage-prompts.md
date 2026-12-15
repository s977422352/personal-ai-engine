# 日常使用提示词（可直接复制）

以下提示词面向已安装并 `pde sync` 后的任意 Agent 客户端（Claude Code / Codex / Cursor / OpenCode / ZCode 等）。Skill 会自动发现；你也可以显式点名。

## 0. 首次 / 能力核对

```text
先运行 pde doctor 和 pde status，告诉我 PDE 是否可用、当前项目识别到什么技术栈和设计规范；如果 PDE 不可用请直接说明并改用项目现有规范。
```

## 1. Quick：小范围 UI 修复

```text
按 PDE Quick 模式修复：登录页主按钮和次要按钮视觉权重太接近，调整主次层级与间距。只做局部修改，保留现有业务逻辑，完成后用 pde review 截图并给出简要审查结论。
```

```text
按 PDE Quick 模式调整这个卡片的颜色和间距：背景从纯白改为 DESIGN.md 的 surface token，内边距改为 12px，边框改用 border token。不要改动组件 props 和交互逻辑，改完截图确认。
```

## 2. Standard：新增普通页面 / 功能界面

```text
按 PDE Standard 模式为这个项目新增「订单详情」页面：先读现有 DESIGN.md 与组件库，用 pde search 检索合适的 dashboard 模式与参考，给出设计方案后更新 DESIGN.md（如需要），再实现。要求保留现有 API 与权限逻辑，覆盖 loading/empty/error/长文本状态，最后用 pde review 做 390/768/1440 截图审查并修复 critical/high 问题。
```

```text
按 PDE Standard 模式重构设置页表单：现有输入框缺少可见标签和错误状态。先输出简短设计方案（不改代码），等我确认后实现并截图验收。
```

## 3. Full：新产品 / 整套 UI 重构

```text
按 PDE Full 模式重新设计这个产品的整套界面：
A. 先扫描项目（pde status），保存现有页面截图基线；
B. 用 pde search 做设计研究，读取我的个人偏好；
C. 至少给出 3 套实质不同的设计方向（信息架构/密度/层级/布局/交互不同，不只是换颜色），在 /tmp 隔离目录做高保真可预览原型并截图对比；
D. 我确认方向后再冻结 DESIGN.md 与 tokens，再进入实现；不要改业务逻辑和接口契约；
E. 每完成一个页面做真实截图审查与修复闭环（最多 3 轮），最后沉淀决策记录。
```

## 4. 设计审查 / Visual Review

```text
对这个页面做一次 PDE 设计审查：运行 pde review http://localhost:5173，读取报告，按 critical/high/medium/low 列出问题与截图证据；对客观项之外的主观维度，基于截图补充带截图路径的视觉发现（用 --visual-findings），再给出修复顺序和轮次预算。不要更新截图基线。
```

```text
只用视觉证据审查这几张截图（路径：...）：评价信息层级、密度、排版、色彩语义、交互效率与 AI 模板感；每个发现必须引用具体截图文件和区域，不允许凭空评分。
```

## 5. 组件设计

```text
按 PDE 组件设计工作流新增 DataTable 组件：先读 DESIGN.md 的 tokens 与现有组件约定，定义 variants/states（hover/focus/disabled/loading/error/empty/长文本）和键盘/ARIA 契约，实现后做预览页并用 pde review 截图验证。保持与现有 API 风格一致。
```

## 6. 响应式 & 可访问性专项

```text
按 PDE 检查这个页面的响应式与可访问性：用 pde review 在 390/768/1440 下截图，重点检查横向溢出、触控目标、标签关联、对比度、焦点可见性与标题层级；按严重度修复后重新截图复验（最多 3 轮）。
```

## 7. 视觉回归

```text
用 PDE 对比当前页面与已批准基线的视觉差异：运行 pde review，解释 baseline_diff 中 changed/size-changed 项，判断哪些是预期改动、哪些是回归；未经我明确确认不要执行 pde baseline update。
```

## 8. 个人审美校准

```text
我不想说话太抽象：这里有两张截图（A 喜欢 / B 不喜欢）。按 PDE design-learning 工作流引导我校准：先问我具体喜欢/不喜欢什么，再总结成带产品类型作用域和置信度的候选偏好；我确认后用 pde learn add ... --status confirmed 写入，不要把我一次的选择当成全局规则。
```

## 9. 项目初始化 / 团队共享

```text
为这个项目建立 PDE 项目级设计资产：运行 pde init --product-type dashboard（或 desktop/mobile/marketing），完善 DESIGN.md 的 tokens 与验收标准，并生成 .pde/acceptance-criteria.md；提交 .pde/ 与 DESIGN.md 供团队共享，但不要把全局知识库复制进仓库。
```

## 10. 非 UI 任务（应跳过设计工作流）

```text
优化这个 PostgreSQL 查询并添加复合索引，不需要调用 PDE 设计工作流。
```
（Agent 应仅按最小规则处理，不加载完整设计知识库。）

## 11. 更新 / 回滚 / 卸载

```text
检查 PDE 是否有可用更新（pde update check），展示变更与风险；未经我确认不要执行 pde update apply。
```

```text
回滚 PDE 到上一个备份版本并运行 pde doctor 验证。
```

```text
卸载 PDE 的全局 Agent 注册（pde uninstall --yes），保留仓库与个人偏好，并展示清理了哪些文件。
```

## 使用小贴士

- 想省 Token：说“Quick 模式”并指定单页/单组件；让 Agent 只读 `pde review` 的 JSON 摘要与相关 reference，不要把整个知识库读入。
- 想要真正“有设计感”：在 Full 模式坚持“先 3 个方向 + 隔离原型 + 我确认”，不要允许跳过 C 阶段直接写业务代码。
- 对审查结果有疑问：检查 `report.json` 的 `scoring.score_coverage_weight` 与 `needs_visual_review`；总分为部分覆盖时不是完整认证。
