# Personal Taste Calibration Pack（审美校准对照样本）

这些样本是**中性公开对照素材**，不含任何个人数据，也不代表用户偏好。用于在对话中与用户做 A/B 选择和特征归因，确认后的偏好才写入私有档案（`${PDE_STATE_DIR:-~/.pde}/preferences/taste-profile.yaml`）。

## 样本

| 文件 | 方向 | 特征 |
|---|---|---|
| `pair-a.html` | 高密度运维控制台（类 Linear / JetBrains 工具感） | 侧栏导航；13px 紧凑排版；表格行高 28–30px；1px 分隔线，不做卡片嵌套；单一主色 + 状态语义色；等宽数字；信息一屏可见 |
| `pair-b.html` | 低密度卡片工作台（类现代 SaaS / 消费级仪表盘） | 居中容器；28px 大标题；14px 正文；14–16px 大圆角卡片；每条记录独立圆角行；胶囊状态标签；更少信息/屏，更多留白 |

## 使用方法（交互式校准）

```bash
# 1) 生成截图方便并排查看
pde review "$PDE_HOME/preferences/calibration/pair-a.html" --out /tmp/pde-calibration/a
pde review "$PDE_HOME/preferences/calibration/pair-b.html" --out /tmp/pde-calibration/b

# 2) 问用户（逐项，一次只问一个维度）：
#    - 更偏好 A 还是 B？为什么？（密度 / 导航 / 卡片 / 圆角 / 字体 / 色彩 / 信息组织）
#    - 哪些特征只在 Dashboard 适用，哪些想全产品统一？
#    - 有没有既有真实软件截图作为正/反例？

# 3) 仅当用户明确确认后写入（先 inferred，再 confirm）：
pde learn add "<用户原话提炼的偏好>" --category density --product-type dashboard \
  --status inferred --confidence low --source "calibration pair A/B 2026-12-15"
pde learn confirm <id> --source "用户明确确认：<原话摘要>"
```

## 规则

- **只记录用户真实确认的偏好**；未确认的一律 `inferred`，不得当作全局规则。
- 单次 A/B 选择不足以得出全局绝对规则；需标注适用产品类型（dashboard / marketing / desktop / mobile / all）。
- 可追加用户提供的真实软件截图到 `approved-designs/` / `rejected-designs/`（私有状态目录，不入公开仓库）。
- 校准样本是通用模式示例，不得当作“个人审美”写入档案。
