# Workflow: Scope Control & Change Requests（范围控制 / 需求变更）

## 统一需求池（5 个桶）
`must`（当前版本必须）· `optional`（当前版本可选）· `next`（下一版本候选）· `explore`（长期探索）· `rejected`（已拒绝）。

```bash
devengine scope add "支持导出 PDF" --bucket next --note "来自 2026-12-15 对话"
devengine scope list
devengine scope set B-001 optional
devengine scope version set v0.1 --goal "..." --in-scope "..." --optional "..." --out-of-scope "..."
```

## 开发中出现新想法/拓展需求
1. 记录：`devengine scope change add "标题" --desc "描述"` → 生成 `CR-NNN` 并自动输出 10 维度影响分析：
   产品目标、当前版本范围、UI/UX、技术架构、数据模型、API 契约、兼容性、安全性、时间成本、测试成本。
2. 默认状态 `proposed`，**不得直接进入当前版本或当前 change**。
3. 向用户呈现影响评估与建议（延后/纳入/切分）。
4. 用户明确批准后才可进入：
   `devengine scope change approve CR-001 --bucket must`（自动加入 `current_version.in_scope` 并写入决策记录）。
   否则 `reject` / `defer`。
5. 每个版本有明确 **Definition of Done**（`devengine scope version` 查看）；禁止因不断发现拓展方向无限延迟版本交付。

## 晋级规则
- `explore` → 通过 G0 评估且用户同意 → 进入 `next` 或新版本。
- `next` → 下一个版本规划时再评估；不自动进入当前版本。
- 项目特有需求留在项目 `.devengine/`；不要写入全局。
