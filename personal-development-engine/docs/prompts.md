# 日常使用提示词

以下提示词可复制到任意已 `devengine sync` 的 Agent 客户端；Skill 会自动触发（也可显式 `$personal-development-engine` / `/personal-development-engine`）。

## 0. 会话开始 / 切换模型 / 恢复工作
```text
先加载 personal-development-engine，然后在项目根运行 devengine resume --json，用 5 行告诉我当前模式、阶段、当前 change、进行中任务和下一步；不要通读所有文档。
```
```text
我切换了模型继续这个项目：请先用 devengine resume 恢复状态，按 next_action 继续，若状态过期先向我确认。
```

## 1. 新想法 → Explore（不立即编码）
```text
我有个想法：<描述>。按 DevEngine Explore 模式处理：先 devengine route 判断模式，帮我写清目标用户、问题、价值假设、替代方案、预期投入、机会成本、止损条件和 2 小时时间盒；只做隔离 PoC 可行性验证，输出 G0 的 proceed/adjust/pause/stop 建议，不要开始正式开发。
```

## 2. 完整新项目 → Full
```text
按 DevEngine Full 模式启动这个新项目：<一句话产品描述>。先 devengine init --mode full，然后按 Phase 0–10 推进，在 G0/G1/G3/G4 给我确认点；UI 设计交给 Personal Design Engine（Phase 4）；每阶段更新 devengine gate/phase 并运行 devengine resume；未经我确认不要发布到生产。
```

## 3. 普通功能 → Standard（OpenSpec）
```text
按 DevEngine Standard 模式实现 <功能>：用 devengine change new 创建 OpenSpec change，写 proposal（含 Out of Scope）、specs（Requirement + Scenario）、design 与 tasks；UI 部分调用 PDE；实现后运行 devengine review --run-tests，测试/质量有问题不得宣布完成。
```

## 4. 小 Bug / 局部修改 → Quick
```text
按 DevEngine Quick 模式修复：<问题描述>。只改相关范围，不创建 PRD/架构文档；补最小测试，完成后运行 devengine review --run-tests 并汇报验证证据。
```

## 5. 工程中途冒出新想法 → 范围控制
```text
开发中我又想到一个扩展需求：<描述>。按 DevEngine 范围控制流程，用 devengine scope change add 记录并给我 10 维度影响分析（目标/范围/UI/架构/数据/API/兼容/安全/时间/测试）；先不要实现，等我批准后再进当前版本。
```

## 6. UI 重构 → 自动调用 PDE
```text
对现有 <页面/模块> 进行 UI 重构。先用 devengine route 确认 UI 委派，然后加载 personal-design-engine（PDE），读取项目 DESIGN.md；按 PDE 的 Standard/Full 流程给出设计方案（Full 需 3 套方向），实现后用 pde review / devengine review --ui 做真实截图审查并修复 critical/high 问题。
```

## 7. 接管老项目 → Rescue
```text
我要接手这个缺少文档的老项目。按 DevEngine Rescue 模式：先 devengine init --mode rescue，逆向理解现有代码与真实业务能力、评估技术债、恢复可运行基线、补最小 OpenSpec specs 与关键 ADR，再和我确认现阶段一个可交付目标；禁止默认推倒重来。
```

## 8. 质量审查 / 验收
```text
运行 devengine review --run-tests --ui http://localhost:5173 并读取报告：列出 verdict、blockers、missing_checks（未安装工具算 gap 不算通过）、PDE 视觉结论与独立性状态；如果有阻塞项先修复再复验（最多 3 轮），不要更新截图基线。
```

## 9. 架构决策
```text
用 devengine adr new 记录这个架构决策：<标题>。按模板写清背景、备选方案 A/B、决策与理由、成本与风险、未来重新评估条件；如有关键技术风险，先在隔离目录做 PoC 并把结果写入证据。
```

## 10. 发布交付
```text
按 DevEngine Release 流程准备 <版本> 发布：确认 G5 通过，填写 docs/release/RELEASE.md 发布清单（版本/构建/迁移/CHANGELOG/回滚/监控/授权）；发布到生产前先向我确认具体对象与范围，未经授权不要执行。
```

## 11. 反馈复盘与知识沉淀
```text
按 DevEngine Phase 10 做本次版本的复盘：记录真实反馈、指标变化、未解决问题、技术债、哪些决策有效/哪些造成返工、下版本优先级；把可复用教训先以 project/unverified 写入 devengine learn，只有已验证且有证据的才建议 promote 到全局。
```

## 12. 学习/工程偏好
```text
把我常说的工程习惯记录为工程偏好（不要写进 PDE 审美档案）：<内容>。用 devengine learn pref add --category ... --source "用户确认"。
```

## 13. 纯知识问题（应不触发流程）
```text
解释一下什么是 B+ 树，和 B 树的区别是什么？——直接回答即可（devengine route 应为 skip，不加载研发流程）。
```

## 小贴士
- 想省 Token：说“Quick 模式”并限定范围；恢复会话只 `devengine resume --json`，按需下钻。
- 想要更强设计：UI 任务让 PDE 走 Full 流程（3 方向 + 隔离原型），在 DevEngine Phase 4 完成后再大规模前端实现。
- 对审查结论不确定：查看 `.devengine/reviews/` 报告中的 `verdict/blockers/missing_checks/independence` 与 PDE 报告的 `score_coverage_weight/verdict`。
