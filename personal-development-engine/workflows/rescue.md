# Workflow: Rescue Mode（接管无文档 / 架构混乱 / 长期停滞项目）

核心原则：**逆向理解 → 恢复可运行基线 → 重建必要规范 → 渐进改进；禁止默认推倒重来。**

## 1. 侦察与逆向理解
- `devengine init --mode rescue` → 生成 `.devengine/`，OpenSpec 可选。
- 扫描代码：入口、构建/运行命令、依赖、配置、目录结构、测试现状。
  `devengine status --json`（分类 `brownfield-undocumented` 等）。
- 输出 `docs/architecture/ARCHITECTURE.md`（现状描述，不是理想架构）：真实业务能力清单、模块边界、数据流、外部依赖、权限与风险。
- 运行现有构建/测试，记录基线：**能否运行？哪些测试通过/失败？** `devengine review --run-tests`（若配置 test_command）。

## 2. 恢复可运行基线
- 修复阻塞运行的构建/配置/依赖（最小必要改动），不顺手重构。
- 保存基线证据（测试输出、启动验证、如 UI 则 `pde baseline save`）。
- 记录已知问题与阻塞：`devengine issue known_issues "..."` / `blockers`。

## 3. 技术债与风险评估
- 列出：高风险耦合、缺失测试、安全/密钥问题、过时依赖、不可运行路径、数据风险。
- 评估修复成本/收益；区分“必须现在处理”和“可延后”。

## 4. 重建最小规范（只补必要的）
- 用 OpenSpec 记录**当前真实行为**（按域写 `openspec/specs/<domain>/spec.md`，只覆盖关键能力，不追求全覆盖）。
- 关键历史决策推断 → `devengine adr new --status accepted --context "反向推断"`。
- 如 UI 为主：调用 PDE（`pde review` / `pde init`）建立项目 `DESIGN.md` 最小规范与截图基线。

## 5. 现阶段目标与门禁
- 与用户确认一个可交付目标（不默认全量重写）：`devengine scope version set v0.1-<...> --goal "..." --in-scope "..." --out-of-scope "..."`。
- 通过 `devengine gate G3 passed --evidence "baseline + debt assessment"`、`G4`（交付目标+验收）、后续 `G5`。
- 制定渐进式改进方案（按风险/价值排序的小步任务，写 OpenSpec change 或 `docs/planning/BACKLOG.md`）。

## 6. 执行
- 后续改动走 Standard/Quick；每次改动保持可运行基线；**未经用户明确同意不进行推倒重来的重写**。
- 记录接手决策与未验证项到 `.devengine/decisions/`；用 `devengine resume` 保持交接。
