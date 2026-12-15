# Engine: Product（Idea / Discovery / Definition）

职责：Phase 0–2 的产品探索与定义，避免“想到就写代码”和需求不清导致返工。

- **Phase 0 Idea**：`workflows/explore.md` + `templates/IDEA.md`（目标用户、问题、价值假设、替代方案、投入、机会成本、止损条件、时间盒与退出条件）。新想法默认进入 `devengine scope add ... --bucket explore`，不自动成为正式开发任务。
- **Phase 1 Discovery**：`templates/RESEARCH.md`；调研真实需求、市场、竞品、可复用开源（许可证）、商业价值、可行性、成本、法律/平台/安全约束；PoC 放隔离目录，不自动作生产代码；输出 G0（proceed/adjust/pause/stop）。
- **Phase 2 Definition**：通过 OpenSpec change（`proposal.md` + `specs/`）定义产品目标、画像、场景、功能/非功能需求、业务规则、权限模型、异常、MVP 边界、明确不做、验收标准、成功指标。商业产品明确用户价值与验证方式；个人工具/技术实验采用轻量价值标准（`project.yaml value_basis`）。
- 门禁：G0（价值与需求验证）、G1（范围与 MVP 确认）。**不得擅自扩大产品范围。**

Commands: `devengine route`, `devengine init`, `devengine change new`, `devengine gate G0|G1`.
