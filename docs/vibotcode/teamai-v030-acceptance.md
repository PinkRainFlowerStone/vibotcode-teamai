# TeamAI 0.30.0 配置验收结论

验收日期：2026-12-04。

本记录针对 `PinkRainFlowerStone/vibotcode-teamai`，以实际安装的 `teamai-cli@0.30.0`、隔离 HOME、临时业务 Git 仓库和正式分支健康检查为准。原始验收清单存在编码乱码和若干与 0.30.0 实际行为不符的假设，本文件记录实测结论。

## 配置合法性

- `teamai doctor --json` 返回 `ok: true`，无 unknown key 或 wrong type 错误。
- `autoUpdate: false` 被解析为团队级 `updatePolicy: skip`，应保留。
- `sessions.publish.attended: ask` 合法；`sessions.publish.unattended: off` 合法。
- manifest 顶层 `version: 1` 被 0.30.0 正常解析，应保留。
- `docs`、`workflows` 是有效资源轴。
- `teamai projects list --json` 不受 0.30.0 支持，验收命令应改为 `teamai projects list`。

## 命名空间与共享指令

- 已删除不存在目录的 `common` Agent/Workflow namespace，Role 和 Project 不再声明空能力。
- `agentsmd/` 是官方支持的共享指令目录，CLI 状态显示为 `claudemd`；它通过 Session Hook 注入，不会出现在 `teamai list rules/docs` 中。
- `npm run validate:teamai` 同时校验正向声明和反向目录覆盖，并检查所有 Role、Project、Profile 和菜单引用。

## 隔离同步

在隔离 HOME 和临时业务仓库中验证 `backend + center-platform`：

- 同步 3 个 Skill、6 条 Rule、7 份 Doc、1 个 Agent、2 条 backend Learning 和 2 个 backend Workflow。
- 未收到前端、前端审查或后端审查执行能力。
- `vibotcode-backend-self-check --driver local` 可解析。
- `vibotcode-backend-development --driver skill` 正确进入 `invoke: ask` 确认流程。
- 清空 Project 后，pull 不再同步 Project Learning；`teamai list learnings` 是仓库清单，不能作为实际同步范围的判断依据。

## Profile 与发布门禁

- `scripts/workspace-profiles.json` 共 23 个 Profile，全部 dry-run 成功。
- `npm run check` 包含跨平台测试、manifest/目录/Profile 一致性校验、Profile 列表解析和 MCP 预设校验。
- `teamai review --branch main --json` 的基线为 `0 fail / 6 warn / 0 info`；6 条 warning 均为 Workflow `invoke` 的最低 CLI 版本提醒。
- `.env`、`.env.*` 已被 `.gitignore` 排除；历史敏感词命中为规范文字或变量名，未发现真实凭据。

## 外部治理项

GitHub API 匿名查询显示仓库当前为 `public`。是否改为 `private` 会影响外部访问和成员接入，需由仓库所有者单独确认并在修改后验证 SSH/HTTPS 拉取权限；该项不通过代码提交自动处理。
