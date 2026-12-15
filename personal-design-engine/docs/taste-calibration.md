# 个人审美校准指南

## 1. 为什么要做

模型无法稳定猜中你的审美；只有把“喜欢什么、在什么产品类型下喜欢、为什么”变成结构化、可解释、可修改的记录，PDE 才能跨项目复用。校准**不强制**在初次安装完成，可逐步积累。

## 2. 记录模型

权威存储：`preferences/taste-profile.yaml`（由 CLI 写入，自动生成可读版 `preferences/personal-taste.md`）。

每条记录字段：

| 字段 | 说明 |
|---|---|
| `id` | 自动生成，如 `pref-003-density` |
| `category` | 风格 / 密度 / 布局比例 / 字体 / 圆角 / 边框 / 阴影 / 色彩 / 导航 / 卡片 / 动效 / 图标 / 桌面原生感 / 专业工具感 / 品牌表现 / 交互效率 |
| `product_type` | `all` 或具体产品类型（dashboard / marketing / desktop / mobile / developer-tool / docs / e-commerce …） |
| `description` | 具体可执行描述（不要“好看一点”这类形容词） |
| `positive_examples` / `negative_examples` | 正/反向示例（真实软件名、截图路径、URL） |
| `status` | `confirmed`（用户明确认可）/ `inferred`（一次选择推测）/ `principle`（通用设计原则） |
| `confidence` | `low` / `medium` / `high` |
| `source` | 来源（用户原话、截图文件名、已验收项目、A/B 决策） |
| `created_at` / `updated_at` | 时间戳 |

规则：
- `inferred` 永远不是全局规则；需要 `pde learn confirm <id>` 才升级为 `confirmed`。
- 项目特有规则留在项目 `.pde/preferences.yaml`，不要写进全局档案。
- 同一偏好在不同产品类型可能相反（营销页要呼吸感，Dashboard 要高密度）——必须用 `product_type` 限定。

## 3. 交互式校准流程（约 10–15 分钟）

1. **收集素材**：准备 2–4 个你喜欢的真实软件截图和 2–4 个不喜欢的；也可以是网站链接或已验收项目界面。
   - 喜欢的截图 → 存到 `preferences/approved-designs/<slug>/screenshot.png` + `notes.md`
   - 不喜欢的 → `preferences/rejected-designs/<slug>/`
2. **追问具体特征**：让 Agent 按 `workflows/design-learning.md` 逐张询问：你喜欢/讨厌的是密度、字体、布局比例、边框/阴影、色彩、导航、还是交互效率？不要只记录“好看/高级”。
3. **检查冲突与作用域**：和现有偏好对照；判断适用于 `all` 还是某产品类型。
4. **确认候选**：Agent 输出候选列表，逐条由你确认。
5. **写入**：

```bash
pde learn add "数据密集型工具采用紧凑密度：行高 32–36px，减少装饰性留白" \
  --category density --product-type dashboard --status confirmed --confidence high \
  --positive "Linear issue list, JetBrains IDE" \
  --negative "营销式大卡片布局用于 admin" \
  --source "用户截图确认 2026-12-15"

pde learn list --json
pde learn confirm pref-004-radius --source "用户明确确认"
pde learn reject pref-005-color
```

6. **验证**：`pde search "<关键词>" --product-type dashboard --json` 确认返回的偏好正确；在下一个 Standard/Full 任务观察是否被合理使用。

## 4. A/B 选择记录

当你在两套方案中选择时：
- 把两个方案与选择理由写入 `preferences/decision-history/<date>-<slug>.md`；
- 默认先用 `--status inferred` 记录“可能偏好”，只有你明确说“以后所有项目都这样”才升级为 `confirmed`。

## 5. 支持的输入方式（自然语言示例）

- “我很喜欢 Linear 的列表密度和快捷键优先，讨厌后台系统里到处大圆角卡片。” → Agent 提取 `density`、`interaction-efficiency`、`cards` 等候选。
- “这个 Dashboard 方案 B 更好，因为信息更紧凑、层级更清楚，但颜色太灰。” → 记录 A/B 决策 + 对颜色的 negative。
- “以后给开发者工具做界面，默认用中性色 + 等宽数字，少装饰。” → 明确为 `confirmed`，作用域 `developer-tool`（或 `all` 若你确认）。

## 6. 使用与优先级

- `pde search "<关键词>" --json` 会返回按产品类型过滤后的偏好。
- 优先级：用户当前指令 > 项目 `DESIGN.md` > 已确认个人偏好 > PDE 通用默认。
- 若项目规范与已确认偏好冲突：遵循项目，并在决策记录中注明；可提醒你是否要更新全局偏好。
- 可随时 `pde learn show <id>` 查看单条记录、`pde learn reject <id>` 归档不再适合的偏好。

## 7. 隐私

个人偏好保存在 `~/personal-design-engine/preferences/`（或 `$PDE_HOME`）；不上传。若要共享该仓库，请在 `.gitignore` 中取消注释 `preferences/` 相关条目，或用私有分支/独立私仓保存偏好数据。

## 8. 当前档案状态

初始安装只写入了 2 条**通用设计原则**（`principle`，非个人确认）：操作型界面单层表面与密度服从产品类型、WCAG AA 可访问性基线。尚无任何 `confirmed` 个人偏好——等待你的真实输入后逐步建立。
