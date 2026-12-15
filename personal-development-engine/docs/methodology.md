# 研发方法论研究与 DevEngine 取舍

> 目标：为独立开发者 + AI Agent 提取**可执行的最小实践**，不照搬大公司组织结构、审批链与文档数量。

每项按 6 个问题评估：①解决什么问题 ②适用阶段 ③是否纳入核心 ④执行成本 ⑤按规模简化 ⑥如何衔接 PDE。

| 方法论 | ① 解决什么 | ② 阶段 | ③ 纳入核心 | ④ 成本 | ⑤ 规模化简化 | ⑥ 与 PDE 衔接 |
|---|---|---|---|---|---|---|
| **Amazon Working Backwards / PR FAQ** | 防止“为技术而做产品”；强制从用户价值和新闻稿视角检验想法 | Phase 0 Idea / Phase 1 Discovery / G0 | **是（轻量变体）** | 低（30–60 分钟写清用户、问题、价值、成功标准） | Explore 用 `templates/IDEA.md` + `RESEARCH.md` 的价值假设/目标用户/成功指标字段；Full 商业项目在 G0/G1 用“用户会怎么向朋友描述它”一段话替代完整 PR FAQ；个人工具/技术实验用轻量价值判断 | PDE：涉及 UI 方向时把目标用户与核心场景带入 PDE Phase B 设计研究；不在 DevEngine 写视觉方案 |
| **GitLab Product Development Flow** | 从想法到交付的可视化阶段、清晰边界与 WIP 控制 | 全周期（模式/门禁/状态） | **是（抽象为 G0–G7 + 5 模式）** | 中 | 五模式即规模裁剪（Quick 跳过多阶段）；Gates 非瀑布，允许并行/重叠；不做多角色审批流 | PDE 作为 Phase 4 设计阶段被引用；PDE 的 review 结果成为 G5 证据 |
| **Dual-Track Agile** | 发现（discovery）与交付（delivery）并行，避免等待完整设计阻塞开发 | Phase 1 Discovery / Phase 4 Design / Phase 5 Architecture 并行 | **是（作为并行规则）** | 低 | 允许技术 PoC 与 PDE 设计并行（Full 工作流明确写出）；不设两个团队 | PDE 的设计研究与 Phase 5 技术风险验证可并行；PDE 产出 `DESIGN.md` 后再大规模前端实现 |
| **Basecamp Shape Up** | 控制范围与时间：固定时间、可变范围、明确“不做”和止损条件 | Explore 时间盒 / G1 范围 / 版本 DoD | **是（核心原则）** | 低 | Explore 必须写时间盒与退出条件；每个版本 `scope version` 定义 in_scope/out_of_scope/DoD；新想法进需求池而非当前版本 | PDE 的 Full 模式要求 3 套方案与用户确认，相当于 shape 阶段的“方向确认”；设计阶段也需明确边界 |
| **Google Engineering Practices** | 代码审查质量、测试与可维护性基线 | Phase 7–8 Implementation / Quality | **是（原则）** | 低 | 吸收：小步提交、测试与实现一起、审查关注正确性/清晰度、不通过删测试过审、作者与审查者分离。不做强制多审批人 | PDE 的 UI 反模式/视觉审查作为独立质量层（G5 的一部分） |
| **Lean Startup** | Build–Measure–Learn、MVP、验证而非假设 | Phase 1 Discovery / Phase 2 MVP / Phase 10 Feedback | **是（商业产品）** | 中 | 商业产品：G0 价值假设 + 成功指标 + G7 真实反馈；个人工具/技术实验：轻量验证（自用频率/结论）见 `project.yaml value_basis` | PDE 原型（隔离目录、可预览）作为低成本实验手段；G7 不要求 UI 指标 |
| **Spec-Driven Development (SDD)** | 先明确“做什么/为什么/如何验证”再写代码，需求可追溯 | Phase 2/6/7；Standard/Full | **是（核心，OpenSpec 为后端）** | 中 | Quick 不建 SDD 文档；Standard 只建一个 OpenSpec change（proposal + 必要 spec + tasks）；Full 完整使用 OpenSpec specs/changes；不另写冲突 PRD 副本 | PDE 的设计规范是 `DESIGN.md`（项目级），与 OpenSpec 需求规范分工：需求→OpenSpec，视觉/交互规范→PDE |
| **Test-Driven Development** | 用测试定义行为、防止回归、支持重构 | Phase 7 Implementation | **是（按任务类型选择）** | 中 | 关键逻辑/修复/接口先写或同步写测试；纯样式/文案小修不必红绿循环；禁止删测试/弱化断言 | PDE 的视觉回归（截图基线）是 UI 侧的“回归测试”，不由 TDD 替代 |
| **Architecture Decision Records (ADR)** | 记录重大决策的背景、备选、理由、风险、重新评估条件 | Phase 5 Architecture（及全周期重大决策） | **是（核心）** | 低 | 仅记录关键/不可逆/有争议决策，不为每个函数写 ADR；`devengine adr new` 模板；索引进 state.decisions | PDE 若需重大视觉方向决策，也记录到 `.devengine/decisions/`（方向选择/理由）并引用 `DESIGN.md` |
| **CI/CD** | 自动化构建、测试、交付，可重复且可回滚 | Phase 8 Quality / Phase 9 Release / 运维 | **是（轻量本地）** | 中 | 不强制搭建远程 CI/CD 服务；`devengine review --run-tests` 本地验证 + `templates/RELEASE-CHECKLIST.md`；个人项目可用 git hook/本地脚本；团队项目接既有 CI | 本地 `pde review` 作为 UI 验收命令可在 CI 中运行（PDE 已支持 JSON/退出码） |
| **DevSecOps** | 安全左移：需求/设计/编码/依赖/发布各阶段考虑安全 | Phase 2/5/7/8/9 | **是（轻量）** | 中 | 需求/设计阶段记录认证/权限/敏感输入；编码禁止硬编码密钥；`review` 内置密钥扫描 + 可选 gitleaks/semgrep/trivy/ruff；发布需授权与回滚 | PDE 的视觉/可访问性审查不覆盖安全；两者在 G5 并列收集证据 |
| **SDLC** | 有阶段、有产物、有验收的端到端交付流程 | Phase 0–10 全生命周期 | **是（作为骨架）** | 高（完整） | 用 5 种模式裁剪：Explore 仅 0–1；Quick 跳过 0–6；Standard 轻量 2/5/6/7/8；Full 0–10；Rescue 反向切入。门禁非瀑布，允许并行与重叠 | Phase 4 直接定义“调用 PDE 的 Quick/Standard/Full”；PDE 仍是独立可调用系统 |
| **Domain-Driven Design** | 用领域边界/语言组织复杂业务，避免耦合 | Phase 2 Definition / Phase 3 Business Flow / Phase 5 Architecture | **是（选择性）** | 中–高 | 只在业务复杂时使用：OpenSpec specs 按 domain 组织；业务流/状态机用 Mermaid；Architecture 记录模块边界与拥有数据。小工具不强制 DDD 分层/聚合根术语 | PDE 信息架构/页面关系以 `USER-FLOWS.md` 的域与流程为输入，不自行发明业务规则 |
| **OWASP 安全开发实践** | 防御常见 Web/应用安全风险（注入、认证失效、敏感数据暴露、越权等） | Phase 2 需求安全约束 / Phase 5 安全模型 / Phase 7 编码 / Phase 8 审查 / Phase 9 发布 | **是（轻量清单）** | 中 | 需求/设计阶段检查身份认证/授权/输入校验/敏感数据/依赖；编码避免拼接 SQL/命令、输出编码、最小权限、不泄露密钥；`review` 用内置 + 可用工具；发布前安全检查清单。个人本地工具按风险裁剪（例如无多用户时权限模型简化） | 与 PDE 可访问性/视觉审查互补，不重叠 |

## 从上游工具吸收的具体方法

| 来源 | 吸收到 DevEngine 的实践 | 未采用/原因 |
|---|---|---|
| **OpenSpec** (v2.4.1) | `openspec/specs` + `changes/<id>/{proposal,specs,design,tasks}.md`；explore→propose→apply→archive；delta requirements + WHEN/THEN scenarios；CLI 的 JSON 契约与 `instructions` | 不安装其 13 个项目级 AI skills（默认 `--tools none`），避免与 DevEngine Skill 争抢触发/重复指令；如需项目级 OpenSpec 斜杠命令可自行 `openspec init --tools ...` 或 `openspec update`，DevEngine 不阻止 |
| **Spec Kit** (v1.5.0) | constitution 思维（项目原则，本项目映射为 `AGENTS.md` 项目约定）；`spec/plan/tasks/converge` 思路；idea assessment 和 bug 扩展的入口分离 | 不默认安装（Python+uv 依赖、偏重）；不并行启用两套规范 |
| **Superpowers** (v7.1.0) | brainstorming 式澄清；red/green TDD；systematic-debugging（先定位根因再修复）；verification-before-completion（完成前必须真实验证）；writing-plans | 不安装其 skills/hooks（会与 DevEngine 路由/触发冲突且自动强制加载）；不启用其可选遥测 |
| **BMAD Method** (v7.2.1) | 单入口+按需模块；Fast Lane vs Full Depth 分级；显式决策向前传递；retrospective；`_bmad/custom` 定制思想（DevEngine 用 `.devengine/project.yaml` + `config/local.yaml`） | 不安装其多角色 agent 集合与 installer（重型、重复流程） |
| **GSD** | （已归档，不参考代码；仅保留其公开理念：context engineering、milestone/phase 分解作为常识） | 原仓库 archived，不采用 |
| **ADR 模板生态** | MADR 风格章节：Status/Context/Options/Decision/Consequences/Revisit | 不 vendor 内容（mixed/CC-BY-NC-SA 许可） |
| **PDE** | 已有 Quick/Standard/Full 设计流程、DESIGN.md、反模式、视觉评分与截图审查 | 不改写 PDE；仅通过适配器调用，避免重复设计知识/审美档案 |

## 最适合独立开发者的最小闭环

```
Idea（轻量 PR/FAQ 思考） → Explore 时间盒 + 隔离 PoC → G0 决策
→ OpenSpec change（需求 + 验收场景）→ 业务流 Mermaid + PDE 设计规范
→ ADR/架构要点 → OpenSpec tasks → 先测试再实现（按任务）
→ devengine review（测试 + 可选安全工具 + PDE 视觉）→ G5
→ 发布清单（需授权）→ 真实反馈/复盘（G7）→ 经验入库（验证后）
```

关键控制点只有 4 个：**G0 值不值得做、G1 做什么/不做什么、G3 架构风险、G5 真实质量证据**。其余门禁按项目规模可简化为记录。
