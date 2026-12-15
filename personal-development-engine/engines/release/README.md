# Engine: Release（Phase 9 Release + Phase 10 Feedback）

- Release：发布清单（`templates/RELEASE-CHECKLIST.md`）、版本号（SemVer）、构建/安装包、CHANGELOG、配置/数据库迁移、发布验证、用户文档、回滚方案、监控/日志策略、授权记录；门禁 G6。
- **未经明确授权不得发布到生产环境**；任何影响真实用户、生产数据、账户、费用或外部服务的操作必须确认并遵守安全边界。
- Feedback：真实用户反馈、核心指标变化、未解决问题、技术债、研发错误复盘、有效/无效决策、无价值功能、下一版优先级（`templates/RETROSPECTIVE.md`）；门禁 G7。
- 开发完成 ≠ 产品验证成功。可复用经验通过 `devengine learn` 沉淀，默认项目范围，验证且通用才 promote 全局。
- 工作流：`workflows/release.md`。
