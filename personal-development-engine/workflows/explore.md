# Workflow: Explore Mode（新想法 / 调研 / 可行性验证）

适用：新软件想法、开源项目研究、技术可行性验证、PoC。**不自动进入正式产品开发。**

## 1. 记录想法（Phase 0 Idea）
使用 `templates/IDEA.md` 写入 `docs/product/IDEA.md`（或仅记录在对话 + `devengine scope add "..." --bucket explore` 二选一，不重复）：
- 原始想法、目标用户、要解决的问题、产品价值假设
- 已知替代方案（开源/竞品/不做的成本）
- 预期投入时间、机会成本、初步止损条件
- **时间盒（time-box）与退出条件**（例如：2 小时内验证 API 可行性即可退出）

## 2. Discovery 探索（Phase 1）
- 调研真实需求、目标市场、竞品、可复用的开源项目（含许可证）、商业价值、技术可行性、实施成本、法律/平台/安全约束。
- 允许在**隔离目录**（如 `/tmp/explore-<name>` 或独立分支）写 PoC；**不得默认把实验代码当生产代码**，也不要在主仓库堆实验目录。
- 输出到 `docs/product/RESEARCH.md`（精简，仅结论与证据链接）。

## 3. G0 决策（必须）
给出 **继续（proceed）/ 调整方向（adjust）/ 暂停（pause）/ 放弃（stop）** 建议及依据：
```bash
devengine gate G0 passed --evidence "research notes + PoC result" --note "proceed: ..."
```
- 不通过 G0 或用户未明确选择继续时：**不要创建产品代码、不要进入 Full/Standard 实现**。
- 用户决定继续后：`devengine init --mode full|standard` 或 `devengine phase definition`，并把结论写入 `.devengine/decisions/`。
