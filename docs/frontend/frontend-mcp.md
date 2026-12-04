# Frontend MCP Baseline

VibotCode 统一维护 Context7、Playwright MCP 与 Chrome DevTools MCP 的版本和启动参数，但不把它们绑定到普通前端 Role 或 Project。默认会话不加载这些工具；需要时由当前 Agent 创建一个只启用所选 MCP 的临时隔离 Codex 辅助进程，取回结果后继续当前会话，避免无关工具 Schema 持续占用上下文。

## 会话模型

- TeamAI `pull` 只投递 `frontend-mcp-session` Skill，不执行 MCP 或 Secret 注入。
- 启动器不运行 `teamai mcp inject`，不切换 `teamai projects set`，不编辑用户或项目的 Codex 配置文件。
- 启动器使用 Codex `-c` 参数把所选 MCP 配置传给新进程；辅助进程退出后配置自然消失。
- 已打开的 Codex 会话不能通过提示词热插拔 MCP。会话内触发的含义是：Skill 识别任务需要后自动运行 `codex exec` 辅助进程，并把结果带回当前会话，而不是要求用户手工输入命令。
- 带 `--prompt` 的默认模式使用 `--ephemeral --approve-for-me`，把 Codex 可写根切到一次性临时目录，业务仓库不在可写根中；同时保留成员已有的认证、模型网关和本地 Plugin 配置解析能力，临时禁用其他已启用 MCP、远程 Plugin、浏览器内置工具和 Hooks，并只回传最终消息。非交互辅助模式拒绝 `--` 后的额外 Codex 参数，调用方不能覆盖工作目录、配置、sandbox 或审批边界。它只负责资料查询、页面检查和运行时诊断；主会话继续负责代码修改与验证。
- 启动器自动选择支持这些 `exec` 参数的 Codex Desktop/CLI，避免 PATH 上旧版 `codex.cmd` 覆盖较新的桌面版；特殊环境可用 `CODEX_BIN` 指定兼容可执行文件。
- 默认只启用一个工具。任务明确需要联合能力时，才在同一命令中选择多个。

## 工具选择

| 任务 | 工具 | 说明 |
| --- | --- | --- |
| 查询框架、库或 API 官方资料 | `context7` | 结果仍需与目标仓库锁定版本、现有代码和官方文档核对 |
| 页面导航、表单操作、交互流程、可访问性快照 | `playwright` | 正式自动化回归仍使用目标仓库已有测试脚本 |
| Console、Network、性能和运行时诊断 | `chrome-devtools` | 不用它绕过权限、数据隔离或真实环境验收 |

微信原生小程序默认只选择 Context7。只有目标仓库真实使用 WebView/H5，且当前任务检查的是该 Web 边界时，才选择浏览器 MCP。

## 自然语言触发

成员直接描述任务，例如“用 Context7 查当前 Vue Router 版本的导航守卫写法”“用 Playwright 验证订单筛选流程”或“用 Chrome DevTools MCP 检查这个页面的 Network 和 Console”。`frontend-mcp-session` Skill 负责选择工具、运行临时辅助进程、读取结果并继续当前会话，成员不需要先执行启动命令。

Agent 内部调用入口如下，仅作为维护与故障排查参考：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-mcp playwright --prompt "验证登录后的订单筛选流程"
```

该模式不会持久化子会话。启动器从用户和项目 Codex 配置中识别明确声明 `command` 或 `url` 的 MCP Server，在命令行临时禁用未选择的服务器和非必要工具，但保留认证、provider、模型覆盖及 Plugin transport 解析；随后给子进程增加防递归、临时工作区和结构化回传约束，并清理整个临时目录。辅助进程返回的内容仍需由当前会话结合目标仓库事实复核。

无 `--prompt` 时启动器保留交互模式。也可显式使用 `--interactive`，但只用于用户明确要求独立持续会话或确需人工登录/接管的情况：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-mcp playwright --interactive --prompt "持续检查登录后的订单流程"
```

维护者确需联合验证时可传多个工具：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-mcp playwright chrome-devtools
```

辅助命令：

```powershell
vibotcode-teamai-mcp --list
vibotcode-teamai-mcp --validate
vibotcode-teamai-mcp playwright --dry-run
```

## 凭据与运行时

Context7 可匿名使用，但匿名请求限额较低。需要更高限额时，在启动命令所在终端设置个人 Key，值不进入团队仓库或 Codex 配置文件：

```powershell
$env:CONTEXT7_API_KEY = Read-Host "Context7 API Key" -MaskInput
```

启动 Context7 时，团队启动器仅在当前进程存在 `CONTEXT7_API_KEY` 时添加环境 Header 映射；缺失时不发送空 Header，直接匿名启动。命令和日志不包含 Key 值。

Playwright 和 Chrome DevTools 首次启动会由 `npx` 获取团队锁定版本，需要能够访问配置的 npm registry。Playwright 启动器优先读取 `PLAYWRIGHT_BROWSER_PATH`，否则自动查找 Chrome 或 Edge，并把实际路径作为 `--executable-path` 传入；找不到浏览器时会在创建子会话前失败。Chrome DevTools MCP 会话要求 Node.js `^20.19.0 || ^22.12.0 || >=23` 和当前稳定版 Chrome；这些限制不影响普通工作区接入或 Context7。

Playwright 与 Chrome DevTools 均使用 `--isolated`。支付、OAuth、生产数据和其他敏感场景必须使用专门测试账号和受控环境，不连接成员日常使用且已登录敏感账号的浏览器资料。

## 版本维护

团队预设固定 package 版本，不使用 `@latest`。升级时必须同时完成：

1. 核对上游官方发布说明、Node.js 要求和启动参数。
2. 更新 `scripts/mcp-session-presets.json` 与本文档记录。
3. 运行 `vibotcode-teamai-mcp --validate`，并分别检查三个工具的 `--dry-run` 输出。
4. 验证普通 Role/Project 的 manifest 没有 `resources.mcp`，确保普通会话不获得 MCP。
5. 对浏览器 MCP 运行 `--help` 启动探测；具备 Chrome 和测试站点时再执行真实浏览器会话。
