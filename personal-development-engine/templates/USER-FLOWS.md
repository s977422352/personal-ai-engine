# USER-FLOWS：<项目名称>

> Phase 3 Business Flow：在正式 UI 设计前明确业务流程、状态机、页面关系与异常恢复。使用 Mermaid 便于版本管理。

## 角色与权限
| 角色 | 说明 | 可执行操作 | 不可执行操作 |
|---|---|---|---|

## 核心用户路径
```mermaid
flowchart LR
  A[入口/首页] --> B{已登录?}
  B -- 是 --> C[主工作区]
  B -- 否 --> D[登录/注册]
  D --> C
  C --> E[核心任务操作]
  E --> F[结果/反馈]
```

## 核心业务状态机
```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Active: 提交/激活
  Active --> Completed: 完成
  Active --> Failed: 失败
  Failed --> Active: 重试
  Active --> Cancelled: 取消
  Completed --> [*]
  Cancelled --> [*]
```

## 页面关系与导航
```mermaid
flowchart TD
  Dashboard --> Detail
  Detail --> Edit
  Dashboard --> Settings
```

## 数据流
```mermaid
sequenceDiagram
  actor User
  participant UI
  participant API
  participant DB
  User->>UI: 触发核心操作
  UI->>API: 请求（契约）
  API->>DB: 写入/读取
  DB-->>API: 结果
  API-->>UI: 响应/错误
  UI-->>User: 状态反馈
```

## 核心操作完整生命周期
- 创建 → 校验 → 提交 → 成功/失败反馈 → 可恢复/重试 → 完成/取消 → 审计/通知（如需要）

## 异常与恢复路径
| 场景 | 系统行为 | 用户恢复方式 | 数据一致性 |
|---|---|---|---|
| 网络失败 | | | |
| 权限不足 | | | |
| 并发冲突 | | | |
| 重复提交 | | | |
| 数据为空/首次使用 | | | |

## 与 PDE 的衔接
- 本文件为 PDE Phase 4 Design（Quick/Standard/Full）的输入；视觉方向与交互细节由 PDE 工作流完成并写入项目 `DESIGN.md`。
