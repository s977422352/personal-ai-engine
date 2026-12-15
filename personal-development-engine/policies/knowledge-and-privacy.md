# 知识沉淀与隐私策略

## 三级知识
- **通用工程经验（global verified）**：经过验证且适用于其他项目的经验；可跨项目复用。
- **项目特有经验（project）**：只在当前项目有意义，默认留在项目范围。
- **未经验证的推测（unverified）**：探索性假设，不得当作既定结论教条；后续验证或拒绝。

## 入库规则
- `devengine learn add ...` 默认 `scope=project status=unverified`。
- 全局 + verified 必须有 `--evidence`（验证方式与适用条件）。
- 只有 `verified` 且有证据的条目才允许 `devengine learn promote` 到全局。
- 全局库（`engines/knowledge/store.yaml`）禁止写入：项目源码、密钥/凭证、生产/客户数据、内部链接、未脱敏日志。
- 不自动上传任何数据到远程仓库或外部服务；不主动 `git push`。
- 工程偏好（`devengine learn pref add`）与 PDE 审美偏好分离：前者是研发流程/架构/测试偏好，后者是 UI/UX 审美，不要混写。

## 分类
verified-technique / architecture-pitfall / security-pitfall / valuable-opensource / effective-process / testing-strategy / deployment-lesson / failure-case / reusable-template / user-engineering-preference
