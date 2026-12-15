# Engine: Knowledge（跨项目研发经验库）

- 文件：`engines/knowledge/store.yaml`（全局）与 `engines/knowledge/preferences.yaml`（用户确认的工程偏好；与 PDE 审美偏好分离）。
- 分类：verified-technique / architecture-pitfall / security-pitfall / valuable-opensource / effective-process / testing-strategy / deployment-lesson / failure-case / reusable-template / user-engineering-preference。
- 三级区分：`scope=global status=verified` 通用工程经验（必须有 `--evidence`，可跨项目复用）｜`scope=project` 项目特有｜`status=unverified` 未经验证推测。
- 流程：`devengine learn add` → `verify --evidence` → `promote`（仅已验证有证据）｜`reject`；`devengine learn pref add/archive`。
- 禁止写入：项目源码、密钥、生产/客户数据；不自动上传远程。策略：`policies/knowledge-and-privacy.md`。
- 方法论参考与开源选型见 `docs/methodology.md`、`docs/open-source-survey.md`。
