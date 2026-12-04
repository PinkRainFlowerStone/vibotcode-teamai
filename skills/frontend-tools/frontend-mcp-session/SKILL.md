---
name: frontend-mcp-session
description: 按需调用 Context7、Playwright MCP 或 Chrome DevTools MCP，并把临时隔离子进程的结果带回当前会话。用户要求查询最新框架文档、操作或检查页面、查看 Console/Network/性能，且这些 MCP 未在当前会话常驻时使用。
---

# Frontend MCP Session

团队 MCP 不绑定普通 Role 或 Project，也不写入持久 Codex 配置。当前会话的工具目录不能动态增加 MCP；由当前 Agent 自动启动一个只加载所选工具的临时 Codex 辅助进程，读取其结果后继续当前工作。不要要求用户复制或手工执行启动命令。

## 工具选择

- 查框架、库或 API 官方资料：`context7`
- 页面导航、表单操作、交互流程或可访问性快照：`playwright`
- Console、Network、性能或运行时诊断：`chrome-devtools`
- 默认只选一个。只有任务明确需要联合能力时才同时选择多个。
- 微信原生小程序默认只使用 `context7`；仅当目标代码真实承载 H5/WebView 时才选择浏览器 MCP。

## 当前会话工作流

1. 先检查当前会话是否已经直接提供目标 MCP。已提供时直接使用，不启动辅助进程。
2. 根据任务只选择必要工具，并把目标 URL、页面状态、库版本、期望检查项和输出要求写进完整任务描述。
3. 从目标业务 Git 仓库运行下面的内部入口。该命令由 Agent 执行，不展示成用户必做步骤：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-mcp <tool> --prompt "<完整任务>"
```

4. 读取命令输出的最终结果，核对其中的证据、失败项和环境限制，再把有效结论用于当前会话。不要把辅助进程的原始输出当作未经复核的最终答案。
5. 辅助进程固定使用 ephemeral 会话和一次性可写目录，业务仓库不在其可写根中。启动器保留成员认证、provider、模型和本地 Plugin 配置解析能力，但临时禁用其他已启用 MCP、远程 Plugin、浏览器内置工具和 Hooks，只向当前会话回传最终消息。代码修改、测试、提交和发布仍由当前会话按原任务权限执行。

启动器会自动告诉辅助进程 MCP 已经加载，并禁止它再次调用本 Skill、TeamAI 或 Codex，避免递归创建会话。

## 交互回退

只有用户明确要求持续操作独立会话，或任务确实需要人工登录/接管时，才使用：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-mcp <tool> --interactive --prompt "<task>"
```

当前宿主不能向用户展示或转交可交互终端时，不在后台启动无法接管的交互会话；改为报告需要人工接管的具体原因。

## 约束

- 不运行 `teamai mcp inject`，不修改 `teamai projects set`，不编辑用户的 `~/.codex/config.toml`。
- 不为了方便使用 `all`；只传用户任务需要的工具。
- 不把普通实现任务整体转交给辅助进程；它只提供 MCP 查询、浏览器检查和诊断结果。
- 启动器找不到支持 `exec --ephemeral` 的 Codex 时，报告升级或 `CODEX_BIN` 配置要求，不降级为会持久化的后台调用。
- 非交互辅助模式不允许通过 `--` 透传额外 Codex 参数；不要尝试覆盖启动器固定的工作目录、配置、sandbox 或审批边界。只有显式 `--interactive` 的独立会话可以使用 Codex 参数透传。
- Context7 Key 是可选项。当前终端存在 `CONTEXT7_API_KEY` 时启动器会使用它以获得更高限额；缺失时匿名启动。不要在聊天中索取或打印 Key。
- Playwright 与 Chrome DevTools 使用隔离浏览器配置，不连接用户日常已登录的浏览器资料。
- Playwright 自动使用 `PLAYWRIGHT_BROWSER_PATH`，或探测本机 Chrome/Edge；缺失时直接报告浏览器前置条件，不启动消耗 Token 的辅助会话。
- 新会话退出后无需清理：启动器只使用 Codex `-c` 临时覆盖，没有持久配置。
