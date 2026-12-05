# TeamAI 0.31.0 配置验收结论

验收日期：2026-12-05。

本记录针对 `PinkRainFlowerStone/vibotcode-teamai`，基线为官方 `teamai-cli@0.31.0`。验收覆盖仓库静态检查、Windows workspace partition、召回规则、隔离 HOME 接入和跨平台命令生成；实际结果以本次变更最终验证日志为准。

## 关键兼容结论

- manifest 顶层继续使用 `version: 1`；Role 与 Project namespace 继续按并集合并。
- Windows partition 大小写识别采用 0.31.0 的只读目录名探测，Codex 受限沙箱不再需要父目录写探针才能得到正确 slug。
- 团队 recall 规则使用 `rules/teamai-recall/RULE.md` 文件夹覆盖；未覆盖的 block 文件继承 0.31.0 内置资源。
- `doctor --json` 的 workspace scope 内部值是 `project`；面向成员的 `status --all` 显示为 `(workspace)`。
- 没有 user scope 时，接入入口显式使用 workspace-only 模式，不要求成员额外执行 user-scope init。

## 接入完成门禁

统一入口只有在以下条件全部满足时才报告成功：

1. `init -> roles set -> projects set -> pull` 全部成功；
2. `doctor --json` 返回 `ok: true`、`scope: project`，且 recall 设置有效；
3. `status --all` 中当前业务仓库只有一个 partition，scope 为 workspace，状态为 `active`；
4. `recall --check` 返回 `RELEVANT` 或 `NOT_RELEVANT`，且没有索引跳过或 workspace 不可读提示；
5. hooks、Role 和 Project 状态命令成功。

## Recall 验收

团队规则除了代码修改、调试和设计决策，还覆盖项目知识问答：模块、页面、组件、服务、入口、调用关系、扩展方式、协议、边界和历史实现经验。`eshop-admin-equity` 的查询“项目内可视化组件有哪些 VisualComponent visualization components”应返回 `RELEVANT`，首条命中《VisualComponent 可视化搭建器的模块协议与扩展边界》。完成项目与 Hooks 信任后必须关闭旧会话并从业务仓库根目录新建会话，自动触发规则才会加载。

## Branch health

0.31.0 仍会针对六个带 `invoke` 的 Workflow 报告低于 0.28.0 的旧 CLI 会丢弃 Workflow 的兼容提醒。允许的基线是 `0 fail / 6 warn / 0 info`，且六条 warning 必须全部是该最低版本提醒；其他 warning 或任意 fail 都是发布阻断。
