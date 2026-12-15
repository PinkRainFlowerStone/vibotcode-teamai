# VibotCode TeamAI 使用手册

本仓库是 VibotCode 团队的 TeamAI 资源仓库。它通过 `teamai-cli` 向业务仓库投递 Rules、Skills、Agents、Docs、Learnings 和 Workflows，使开发、检查与代码审查使用同一套团队约束。

面向成员的离线图形化手册位于 `docs/vibotcode/vibotcode-teamai-operation-manual.html`，可直接用浏览器打开；本 README 是同一流程的可审查文本版本。

当前基线：

- TeamAI CLI：官方正式版 `0.31.0`
- 团队仓库：`git@github.com:PinkRainFlowerStone/vibotcode-teamai.git`
- 资源合并策略：官方 `0.31.0` 的 Role 与 Project 并集
- 工作流驱动：`local`
- 自动更新：关闭，由成员显式执行 `teamai.cmd pull`（Linux/macOS 使用 `teamai pull`）
- 前端 MCP：默认不注入；由会话按任务自动调用只启用 Context7、Playwright 或 Chrome DevTools 的临时隔离辅助进程

## 1. 核心使用模型

每个接入 TeamAI 的业务工作区都必须选择：

1. 一个 `role`：决定允许使用的能力上限。
2. 一个 `project`：决定当前业务领域或前端运行平台。

TeamAI `0.31.0` 会合并当前 Role 与 Project 声明的 namespace。Role 负责职责能力，Project 负责平台或服务上下文；两者不是交集授权，因此清单必须避免把另一领域的 Skill、Agent 或 Workflow 放入 Project。

### 角色

| Role | 用途 |
| --- | --- |
| `common` | 通用上下文、项目接入与变更验证，不提供领域 Agent 或 Workflow |
| `frontend` | PC 与移动 Web 前端开发 |
| `frontend-mini-program` | 微信原生小程序开发；不加载 Vue 3 Web 实现能力 |
| `backend` | 后端开发，按实际后端服务加载开发能力 |
| `frontend-review` | PC、移动 Web、微信小程序前端代码审查 |
| `backend-review` | Java 后端代码审查与质量门禁 |

### 项目与平台

前端只按运行平台区分，不按业务仓库名称区分：

| Project | 适用范围 |
| --- | --- |
| `frontend-pc` | PC 管理后台、桌面 Web |
| `frontend-mobile` | H5、移动 Web |
| `frontend-mini-program` | 微信原生小程序；其他小程序或跨端项目只复用平台中立风险规则 |

后端按服务仓库区分，因为各服务的职责、依赖和数据边界不同：

`center-platform`、`center-gateway`、`center-point`、`center-vip`、`center-manage`、`center-mall`、`center-chain`、`xxl-job`。

通用项目为 `vibotcode`，只与 `common` 角色配合使用。

### 合法组合

| 使用场景 | Role | Project | 主要能力 |
| --- | --- | --- | --- |
| 通用项目梳理 | `common` | `vibotcode` | 项目接入、上下文梳理、变更验证 |
| PC 前端开发 | `frontend` | `frontend-pc` | Vue 3 开发、前端 Agent、前端自检 |
| 移动 Web 开发 | `frontend` | `frontend-mobile` | Vue 3 开发、移动端约束、前端自检 |
| 微信小程序开发 | `frontend-mini-program` | `frontend-mini-program` | 原生小程序开发、平台 Agent、小程序自检 |
| 后端开发 | `backend` | 对应后端项目 | 后端开发、项目约束、开发及自检 Workflow |
| 前端审查 | `frontend-review` | 对应前端平台 | `finance-frontend-code-review`、Reviewer、审查 Workflow |
| 后端审查 | `backend-review` | 对应后端项目 | 后端代码审查 Skill、Reviewer、审查 Workflow |

统一 Node 接入入口会拒绝非法组合。由于官方 `0.31.0` 使用 Role 与 Project 并集，小程序开发、前端审查和后端审查均使用独立 Role，Project 只放平台或服务上下文，避免 Web、小程序、开发与审查执行能力跨域投递。

前端审查的规范 Skill 名称固定为 `finance-frontend-code-review`。它保留原始 Skill 的身份、审查协议和输出格式，并在团队副本中补充 PC、移动 Web、小程序平台画像及 TeamAI 调用适配。旧名称 `frontend-code-review` 不再作为别名或第二套 Skill 使用，避免 Agent、Workflow 和成员本地投递出现双份资源。

## 2. 环境准备

需要准备：

- Git 和团队 GitHub SSH 权限
- Node.js 20 或更高版本，以及 npm
- TeamAI CLI `0.31.0`
- 支持的 Agent 工具，例如 Codex
- 完整使用 GitHub 发布能力时，需要 GitHub CLI `gh`，并完成 `gh auth login`
- Context7 可匿名使用；个人 API Key 仅用于提高限额，存在时只从当前终端环境读取

普通工作区接入只要求 Node.js 20 或更高版本。Playwright MCP 需要本机 Chrome、Edge 或通过 `PLAYWRIGHT_BROWSER_PATH` 指定的兼容浏览器；Chrome DevTools MCP 还要求 Node.js 满足 `^20.19.0 || ^22.12.0 || >=23`，并安装当前稳定版 Chrome。

安装并确认版本。Windows PowerShell 使用：

```powershell
npm install -g teamai-cli@0.31.0
teamai.cmd --version
gh auth status
```

如果 Windows PowerShell 提示执行 `teamai.ps1` 被禁止，统一使用 `teamai.cmd`，例如 `teamai.cmd pull`。团队当前锁定官方 `0.31.0`，不要单独升级个人 CLI。

### TeamAI 0.31.0 配置约定

- `teamai.yaml` 的 `autoUpdate: false` 是 0.31.0 支持的团队策略，会解析为成员设置中的 `updatePolicy: skip`，不是未知字段。
- `sessions.publish.attended: ask` 是合法值，也是有人参与会话的默认策略；`unattended: off` 继续阻止无人值守会话自动发布。
- `manifest/roles.yaml` 和 `manifest/projects.yaml` 顶层 `version: 1` 是当前 manifest schema，必须保留。
- `agentsmd/` 是 TeamAI 支持的共享指令目录，状态中归类为 `claudemd`，通过会话 Hook 注入工具上下文，不作为普通 Rule 或 Doc 文件复制。
- `teamai.cmd projects list` 在 0.31.0 没有 `--json` 参数；验收项目清单时使用普通输出和 `npm run validate:teamai`。
- 团队 recall 覆盖使用 0.31.0 正式支持的完整 `rules/teamai-recall/` 目录资源，必须同时包含 `RULE.md`、`block.md` 和 `block-direct.md`。该目录不属于 Role/Project namespace：支持 recall subagent 的 Host 由 `block.md` 强制先调用 `teamai-recall`，不支持该 subagent 的 Host 由 `block-direct.md` 直接执行 `teamai recall`。

### CLI 版本升级流程

团队升级 TeamAI CLI 时必须统一进行，禁止成员单独先升级：

1. 在独立维护分支更新 `scripts/workspace-profiles.json` 的 `defaults.teamaiVersion`，并同步 README 与兼容性文档。
2. 管理员安装候选版本，运行 `npm run check` 和 `teamai.cmd review --branch <分支> --json`。
3. 在隔离 HOME 和临时业务仓库中至少验证一个前端、一个小程序、一个后端和一个审查 Profile 的 `init -> pull -> doctor`。
4. 合并发布后通知成员安装同一精确版本，再执行 `teamai.cmd pull --force`、`teamai.cmd doctor` 并新开会话。
5. 确认 Dashboard、Hooks、Workflow 和按需 MCP 行为没有回归后，才更新团队基线说明。

macOS Terminal 使用：

```bash
npm install -g teamai-cli@0.31.0
teamai --version
gh auth status
```

团队接入和 MCP 入口的核心逻辑均由 Node.js 执行，并通过 `process.platform` 自动识别 Windows、macOS 和其他 Unix 环境。Windows 自动选择 `teamai.cmd`、`npx.cmd` 和 `where.exe`；macOS 自动选择 `teamai`、`npx` 和 `which`。Windows 的 Git 长路径检查不会在 macOS 上执行。

下文未重复列出双平台版本的命令以 Windows PowerShell 为例；在 macOS Terminal 中将 `teamai.cmd` 替换为 `teamai`、`npx.cmd` 替换为 `npx`，其余参数保持不变。

Windows 成员首次接入前必须启用 Git 长路径支持，否则 TeamAI 数据目录叠加 Skill、Rule 的多级目录后可能导致 clone 或 checkout 失败：

```powershell
git config --global core.longpaths true
git config --get core.longpaths
```

第二条命令应输出 `true`。接入脚本会检查该配置，但不会自动修改用户的全局 Git 配置。

## 3. 首次接入业务仓库

成员先进入目标业务 Git 仓库根目录，再执行接入命令。入口仍会校验并解析实际 Git 根目录，所有 TeamAI 初始化和资源写入都以该根目录为 workdir，不需要额外传 workspace 路径。

官方 `teamai init` 只接收 Role 和 Project 参数，不会展示 VibotCode 的业务场景菜单，也不会判断二者是否属于合法组合。团队入口使用 `scripts/workspace-profiles.json` 维护唯一组合表，在执行任何 TeamAI 命令前完成选择和校验。

### 统一入口：一行命令接入新 workspace

无论是全新机器首次加入团队，还是已加入成员接入另一个业务仓库，都使用同一个 `vibotcode-teamai-setup` Node 入口。该入口不依赖任何固定 TeamAI 数据目录。安装好 Git、Node.js 20 和 `teamai-cli@0.31.0`，并配置团队仓库 SSH 权限后，在业务仓库根目录直接执行。

Windows PowerShell：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup
```

macOS Terminal：

```bash
npx --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup
```

`npx.cmd`（Windows）或 `npx`（macOS）会通过 GitHub 官方 SSH-over-443 地址把团队仓库作为临时、无依赖的 npm package 放入 npm 缓存，然后执行 package 的 `vibotcode-teamai-setup` bin。该地址保持 Git/SSH 获取，不依赖 GitHub HTTPS tarball 或 npm registry 发布。bin 直接指向同一份 `scripts/setup-workspace.mjs`，不会复制场景映射或初始化逻辑。

选择完成后仍由官方 `teamai init` 创建并管理正式 TeamAI checkout。Workspace scope 的 clone 位于 TeamAI 管理的项目隔离数据目录，路径属于内部实现，成员不应查找、复用或依赖该目录中的脚本。删除 npx 的 npm 缓存不会影响已经接入的业务仓库。

如果机器没有 GitHub CLI，首次加入时直接选择 Git Provider：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --provider git
```

使用 `npx.cmd` 而不是 `npx`，可避免 Windows PowerShell 因执行策略阻止 `npx.ps1`。命令不会执行未经审查的远程 PowerShell 文本；npm 只从指定 Git 仓库 checkout package，并由本机 Node.js 运行仓库内受版本控制的入口。

### 可选：维护 checkout 的本地入口

只有明确自行克隆并维护本仓库源码的管理员或贡献者，才使用本地包装入口。这里的路径是用户主动维护的源码 checkout，不是 TeamAI workspace init 保证创建的位置。

Windows PowerShell：

```powershell
& "<vibotcode-teamai源码checkout>\scripts\setup-workspace.cmd"
```

macOS Terminal：

```bash
sh "<vibotcode-teamai源码checkout>/scripts/setup-workspace.sh"
```

两个包装入口都只负责启动同一个 `setup-workspace.mjs`；操作系统判断、场景校验和 TeamAI 命令生成不会在包装脚本中重复维护。`.cmd` 入口不受 PowerShell `.ps1` 执行策略限制。菜单提供：

仓库的 `Platform check` CI 会在 `windows-latest` 和 `macos-latest` 上分别运行共享检查，并实际启动 npm bin 入口以及对应的 `.cmd`、`.sh` 包装入口。跨平台入口调整必须保持该矩阵通过。

1. 通用项目梳理。
2. PC 前端开发。
3. 移动 Web 前端开发。
4. 微信小程序开发。
5. 前端代码审查，再选择 PC、移动 Web 或微信小程序。
6. Java 后端开发，再选择具体服务。
7. Java 后端代码审查，再选择具体服务。

输入 `0` 或 `q` 会安全取消，不执行 `init` 或 `pull`。非法输入同样会在执行 TeamAI 前终止并返回非零退出码。

入口默认使用：

- Team repo：`git@github.com:PinkRainFlowerStone/vibotcode-teamai.git`
- Agent：`codex`
- Provider：`github`
- 用户级安全资源继承：自动探测；只有已存在有效 user scope 时才开启

Provider `github` 会在初始化前检查 `gh` 是否存在并已认证。机器没有 GitHub CLI 或只需要使用现有 Git/SSH 凭据时，使用：

```powershell
& "<vibotcode-teamai源码checkout>\scripts\setup-workspace.cmd" --provider git
```

普通成员不需要维护该 checkout，也不应从 TeamAI 项目隔离数据目录寻找脚本。npx 与可选本地入口接受完全相同的参数，并调用同一 Node 主入口和唯一 JSON 场景映射。

### 非交互和重新配置

自动化环境使用 `--profile`，所有 Profile 仍从同一配置文件读取：

```powershell
# PC 前端开发
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --profile frontend-pc-dev

# 移动 Web 前端审查，只使用 Git/SSH Provider
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --profile frontend-mobile-review --provider git

# center-platform 后端开发
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --profile center-platform-dev
```

查看全部 Profile：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --list-profiles
```

只有明确重新配置已有工作区时才使用 `--reconfigure`。该参数只在此时向 `teamai init` 添加 `--force`：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --profile frontend-pc-review --reconfigure
```

兼容旧自动化的显式 Role/Project 方式仍可使用，但组合必须存在于同一 Profile 配置中，否则入口会拒绝：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-setup --role backend-review --project center-platform
```

`scripts/setup-workspace.ps1` 现在只负责把 PowerShell 参数转发给同一个 Node 入口，不再包含独立组合表。执行策略允许 `.ps1` 时，可继续使用：

```powershell
& "<vibotcode-teamai源码checkout>\scripts\setup-workspace.ps1" -Profile frontend-pc-dev
```

### 受限环境手工回退

无法运行团队入口时，可直接执行官方 CLI，但必须自行从“合法组合”表选择 Role/Project。官方 CLI 不会替团队拒绝跨领域组合：

```powershell
teamai.cmd init git@github.com:PinkRainFlowerStone/vibotcode-teamai.git `
  --provider git `
  --role frontend `
  --project frontend-pc `
  --agent codex `
  --no-inherit-user-scope
teamai.cmd roles set frontend
teamai.cmd projects set frontend-pc
teamai.cmd pull
teamai.cmd doctor
teamai.cmd hooks list
teamai.cmd status
```

团队入口成功选择场景后，按以下顺序执行，并在任一步失败时停止：

`init -> roles set -> projects set -> pull -> doctor --json -> hooks list -> status -> status --all -> recall --check`

只有 doctor 确认 workspace scope、当前 partition 在 `status --all` 中为 `active`、recall 冒烟检查返回 `RELEVANT` 或 `NOT_RELEVANT` 后，入口才显示完成。最后会再次显示有效 Role、Project、Provider、Agent、workspace root、partition 和 recall 结果。`recall --check` 只验证检索管道和 workspace 可读性，不验证 Agent 是否会自动触发 Recall。没有 user scope 时入口自动使用 `--no-inherit-user-scope`，这不是错误，也不需要再执行一次 user-scope init。Codex 用户还必须信任项目与 TeamAI Hooks，关闭旧会话并从该业务仓库根目录新建会话，Dashboard 和自动召回才会按正确工作区生效。

## 4. Codex 必做配置

TeamAI 的文件已投递，不代表 Rules 已经在 Codex 会话中生效。Rules 依赖 TeamAI Hooks 注入，首次接入必须完成以下操作：

1. 在 Codex 中信任当前项目。
2. 在 Codex 的 `/hooks` 或设置页中信任 TeamAI Hooks。
3. 完成信任后新建一个 Codex 会话。
4. 在新会话中执行一次 `teamai.cmd doctor` 并检查提示。

`teamai.cmd doctor` 返回成功，只说明文件和基础配置可用；如果仍提示项目或 Hooks 未信任，Rules 可能没有注入当前会话，不能把该结果视为完整生效。

接入后可用以下命令核对 workspace 与知识能力：

```powershell
teamai.cmd status --all
teamai.cmd doctor --json
teamai.cmd recall --check "模块 组件 职责 调用链 architecture component responsibility call chain"
```

当前业务仓库对应 partition 必须显示 `[active]`；doctor JSON 的 `scope` 应为 `project`（这是 CLI 对 workspace scope 的内部名称），且 `memberSettings` 中 `recallEnabled.effective` 为 `true`。`recall --check` 返回 `RELEVANT` 或 `NOT_RELEVANT` 都只说明检索管道可用，不要求某条 Learning 排名第一，也不能代替 Agent 自动触发验收。

自动触发必须按新用户冷启动路径验证：在没有可复用旧会话、旧索引结果或本机历史缓存作为证据的环境中完成 workspace 配置和项目/Hooks 信任，关闭旧会话，再从业务仓库根目录新建会话。向 Agent 发起自然语言项目知识问题，例如询问模块盘点、组件职责、调用链、编排扩展、协议边界或历史经验，并确认 Host 实际运行了 `teamai-recall` subagent 或直接 `teamai recall`，而不是仅凭最终答案包含本地源码信息判定成功。

## 5. 日常使用规则

开始工作前建议执行：

```powershell
teamai.cmd status
teamai.cmd pull
teamai.cmd doctor
```

必须重新执行 `teamai.cmd pull` 的场景：

- 团队仓库发布了新版本。
- 修改了 `role` 或 `project`。
- 新建了工作区、独立 clone 或 worktree。
- 本地投递文件缺失或 Workflow 无法发现。

### 团队知识召回与贡献

项目知识、架构、盘点和解释类问题必须先召回团队知识，包括模块/页面/组件/服务清单、职责与入口、调用链与数据流、编排与扩展、协议与边界、历史经验。不能因为问题只读、询问“有哪些”，或本地源码可能包含部分答案而跳过。只有用户明确禁止 Recall、真实尝试后 Recall 不可用，或问题与团队项目明显无关时才跳过，并应披露不可用情况。普通代码修改、调试和设计决策仍按规则优先召回，但可使用其单独的轻量跳过条件。

0.31.0 通过 `rules/teamai-recall/RULE.md`、`block.md` 和 `block-direct.md` 投递同一触发契约。支持 recall subagent 的 Host 必须先且单独调用 `teamai-recall`；其他 Host 直接运行双语高信号词的 `teamai recall`。完成项目与 Hooks 信任后必须新开会话，旧会话不会热加载新规则。

手工验证召回：

```powershell
teamai.cmd recall --check "模块 组件 职责 调用链 architecture component responsibility call chain"
teamai.cmd recall "模块 组件 职责 调用链 architecture component responsibility call chain"
teamai.cmd recall status
```

`--check` 返回 `RELEVANT` 或 `NOT_RELEVANT` 表示检索管道可用，但不证明 Agent 自动调用了 Recall。自动触发验收必须从业务仓库根目录的新会话发起自然语言项目知识问答，并检查 Host 的实际 subagent/Recall 调用记录。不要使用本机旧缓存、旧会话答案或某条 Learning 的固定排名作为新用户验收证据。出现 `Nothing was searched:` 表示当前 workspace 配置不可读，不能解释为“团队没有知识”。`Recall skips the older index` 表示有索引未参与检索，也必须作为故障信息保留。

Learning 保存与发布遵循 `rules/common/learning-publication-governance.md` 和 `skills/common/teamai-learning-governance/SKILL.md`。手工分享、官方 `teamai-share-learnings` Workflow、friction reminder 降级路径及其他 Session 的经验提炼均适用。

这套治理是团队对 Agent、Workflow 和发布维护流程的操作门禁，不是 `teamai-cli` 的技术权限控制。它不能阻止成员绕过 Agent，在终端直接执行官方 `teamai contribute`；直接操作 CLI 的成员仍须自行遵守确认、去重、范围写回、召回验证和远端发布验收要求。

| 状态 | 判定与下一步 |
| --- | --- |
| 本地候选保存 | AI 先生成候选标题、候选适用范围和 Context/Solution/Lessons 内容；标题只是草案，尚未被用户批准，不得执行 contribute 或将文件交给 Workflow contribute 步骤。 |
| 用户批准 | 展示候选摘要和路径，请用户明确确认规范名称、仓库/项目、平台/运行端、模块/组件、适用与不适用范围，以及是否合并、替代或关联已有 Learning。批准本身不表示已远程发布。 |
| 更新 canonical | 同一主题和适用范围已有规范 Learning 时，更新唯一 canonical 文件并移除已合并旧文件；不得再次执行 `teamai contribute` 追加随机文件。 |
| 新增独立 Learning | 只有适用边界不同、可独立召回且确有长期保留价值时才新增文件；关系和边界必须经用户确认。 |
| 远程 Learning 发布 | 确认、写回、去重与召回验证完成后，维护者再单独批准提交/推送；必须有远端证据，不能把候选生成、用户批准或 `Saved locally` 写成已采纳或已发布。 |

发布前先召回并检查同主题 Learning，优先更新或合并为单一规范知识。官方 `teamai contribute` 每次生成新文件，不能用来更新 canonical。普通内容修订不得用 `SUPERSEDES` 保留同标题旧版本；`SUPERSEDES` 只用于边界不同、必须共存且具有审计价值的独立知识。确需保留多份时，再用 `SUPERSEDES`、`REFERENCES` 或 `CONFLICTS_WITH` 表达关系。用户修改名称、范围、关系或正文后，先同步候选文件名、frontmatter 的 `title` 与关系字段、Context、正文适用/排除边界及召回用语；重大修改需重新展示确认。不得继续发布 AI 原稿。

未获明确确认时只可本地保存。沉默、分析会话的授权和无人值守运行都不能代替用户批准。官方 Workflow 应在交互 `learning` 步骤或人工审批处完成确认，再进入 `contribute`；使用 `--hitl person`，不得用 `--auto-approve` 放行 Learning 发布。无人值守必须停在远程贡献之前并报告待确认项。

发布验收包括代表性的 `recall --check` 和完整 `recall`：用实际用户术语与自然同义表达检查目标知识、适用边界及重复条目影响；不机械堆词、不承诺固定排名。候选验证证据不能代替用户确认；远程发布后还应在消费端复验。检索限制须披露并获用户接受。

以下 `contribute` 命令仅用于上述门禁全部完成、用户已批准的**新增独立 Learning**：

```powershell
teamai.cmd contribute `
  --file "<learning-file.md>" `
  --title "<用户确认的规范标题>" `
  --namespace "<当前允许的namespace>" `
  --scope workspace
teamai.cmd doctor --json
```

macOS/Linux 使用以下单行命令，不复制 PowerShell 的反引号续行：

```bash
teamai contribute --file "<learning-file.md>" --title "<用户确认的规范标题>" --namespace "<当前允许的namespace>" --scope workspace
teamai doctor --json
```

`contribute` 报告 `Saved locally` 或“可重试队列”只表示内容已安全保留在当前 workspace，尚未完成团队发布，即使命令退出码为 0 也不能按成功处理。只有远端发布完成，且随后 `doctor --json` 中 `Contributed learnings are published` 为 `ok: true`，才算知识推送成功。若命令提示 CLI 或 workspace 未初始化，先在业务仓库根目录检查 `status --all` 和 `doctor --json`；不要用 user-scope init 修复 workspace。

同主题更新使用显式维护 checkout，不依赖 `~/.teamai/projects` 内部 hash 路径。维护者先从远端 `teamai-learnings` 创建独立 checkout 或 `learning-maintenance/*` 分支，再执行：

```powershell
node "<vibotcode-teamai源码checkout>\scripts\learning-maintenance.mjs" audit `
  --checkout "<teamai-learnings-checkout>"
node "<vibotcode-teamai源码checkout>\scripts\learning-maintenance.mjs" update `
  --checkout "<teamai-learnings-checkout>" `
  --candidate "<用户确认后的候选.md>" `
  --confirmation "<确认清单.json>"
# 检查计划后才添加 --apply；命令不会 commit 或 push
```

团队仓库版本发布后，也可通过 Git package 调用同一脚本：`npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-learning ...`；macOS 把 `npx.cmd` 换成 `npx`。两种入口共享同一实现和审计规则。

确认清单必须包含 `confirmed: true`、规范标题、适用范围、`merge-update-single-canonical` 关系决策、canonical 文件和同一 checkout 内的全部待合并文件。`--apply` 只更新 canonical 并删除已确认的重复文件；不得把其他 workspace partition 的陈旧快照放入同一次更新。随后必须复查 Git diff、运行 `audit`、代表性 Recall 和仓库检查，再由维护者单独审批提交/推送。

VisualComponent 的复核样例位于 `tests/fixtures/visualcomponent-two-stage-migration-plan.json`：阶段一仅在当前 `~/.teamai/learnings-wt` 合并 2026-12-06 到 2026-12-15；阶段二在确认旧 corrupt partition 为 `0 ahead`、clean、无 pending 后，由 partition recovery 备份并隔离其中的 2026-11-24 陈旧快照。两阶段不共享确认清单，也不会读取、删除或发布用户真实数据。

如果 `status --all` 显示当前 partition 为 `corrupt`，统一 setup 默认停止。确认需要恢复时，在原接入命令后添加 `--repair-partition`。入口从 `status --all` 提供的数据根定位分区，不猜内部 hash：发现 pending Learning、Learning checkout 未提交/未推送内容或 checkout 不可读时，会先把知识数据复制到 recovery 目录、生成报告并停止；只有确认没有未发布知识时才隔离整个损坏分区并继续重新初始化。不要手工删除分区目录。

### 前端 MCP

普通前端 Role 和 Project 不注入 MCP，不向 Codex 持久配置写入 MCP Server，也不让无关会话承担工具 Schema 的 Token 开销。当前会话不能动态增加 MCP 工具；需要时由 `frontend-mcp-session` Skill 自动创建一个只加载指定工具的临时隔离 Codex 辅助进程，取回结果后继续当前会话。

成员不需要先执行命令。直接在会话中说“用 Context7 查询……”“用 Playwright MCP 验证……”或“用 Chrome DevTools MCP 检查……”，Agent 会选择必要工具并自动运行。下面的入口只用于维护和故障排查：

```powershell
npx.cmd --yes --package "git+ssh://git@ssh.github.com:443/PinkRainFlowerStone/vibotcode-teamai.git#main" vibotcode-teamai-mcp playwright --prompt "验证订单筛选流程"
```

带 `--prompt` 的入口默认使用 `codex exec --ephemeral --approve-for-me`，并把 Codex 可写根切到一次性临时目录；业务仓库不在可写根中。启动器保留成员已有的认证、模型网关和本地 Plugin 配置解析能力，但在本次进程中禁用其他已启用 MCP、远程 Plugin、浏览器内置工具和 Hooks，只回传最终消息，再通过 Codex `-c` 临时覆盖启用选中的 MCP。非交互辅助模式拒绝 `--` 后的额外 Codex 参数，不能由调用方覆盖工作目录、配置、sandbox 或审批边界。启动器会从本机 Codex Desktop/CLI 中选择支持这些参数的版本，跳过 PATH 上不兼容的旧 CLI；也可用 `CODEX_BIN` 显式指定兼容版本。它不执行 `teamai mcp inject`，不修改 TeamAI Project，也不写入 `~/.codex/config.toml` 或业务仓库 `.codex/config.toml`。辅助进程退出后无需清理。无任务参数或显式传入 `--interactive` 时才进入独立交互会话。

Context7 默认匿名启动。需要更高限额时，在启动命令所在终端预先设置个人 `CONTEXT7_API_KEY`；启动器只引用环境变量名，不把 Key 写入命令、仓库或 Codex 配置文件。

```powershell
$env:CONTEXT7_API_KEY = Read-Host "Context7 API Key" -MaskInput
```

团队固定使用 `@playwright/mcp@0.0.86` 和 `chrome-devtools-mcp@1.15.0`，不使用 `@latest`。两者默认使用隔离浏览器配置，不连接成员日常使用且已登录账号的 Chrome。完整触发规则、参数和验证方式见 `docs/frontend/frontend-mcp.md`。

切换角色或项目：

```powershell
teamai.cmd roles set frontend-review
teamai.cmd projects set frontend-pc
teamai.cmd pull --force
teamai.cmd doctor
```

角色和项目是当前 Git 工作区的 TeamAI 选择。开发与审查需要同时保持不同角色时，使用独立 clone；同一 Git 仓库的 linked worktree 会共享 TeamAI 项目配置，不适合承载不同角色选择。

## 6. 前端开发

先按运行平台选择项目：

- PC 或桌面管理端：`frontend + frontend-pc`
- H5 或移动 Web：`frontend + frontend-mobile`
- 微信原生小程序：`frontend-mini-program + frontend-mini-program`

平台必须根据目标仓库的真实运行环境判断，不能根据业务仓库名称猜测。

开发时遵循以下顺序：

1. 读取目标仓库配置、相邻代码、接口契约和已有实现。
2. 使用投递的开发 Skill 和 Agent 完成功能。
3. 按改动触点执行仓库已有的 lint、typecheck、test、build 或手工验证。
4. 启动对应自检 Workflow，记录实际执行命令、未执行项和残余风险。

PC 与移动 Web 自检：

```powershell
teamai.cmd workflow start vibotcode-self-check `
  --driver local `
  --inputs '{"task":"描述本次前端改动"}'
```

微信小程序自检：

```powershell
teamai.cmd workflow start vibotcode-mini-program-self-check `
  --driver local `
  --inputs '{"task":"描述本次小程序改动"}'
```

小程序规则以微信官方约束、当前基础库行为和目标仓库证据为优先。WebView 壳规则只在目标代码确实使用 `<web-view>` 承载 H5 时启用，不把参考模板当作默认架构。

## 7. 后端开发

后端开发必须选择实际服务对应的 Project，例如：

```powershell
teamai.cmd roles set backend
teamai.cmd projects set center-platform
teamai.cmd pull --force
```

启动完整开发 Workflow：

```powershell
teamai.cmd workflow start vibotcode-backend-development `
  --driver local `
  --inputs '{"task":"实现具体后端需求并说明验收条件"}'
```

该 Workflow 按 `plan -> implement -> verify` 执行，并创建独立工作区或分支。它不会自动合并代码。完成后必须由开发者检查 diff、验证结果和残余风险，再手工决定是否合入。

只执行后端自检：

```powershell
teamai.cmd workflow start vibotcode-backend-self-check `
  --driver local `
  --inputs '{"task":"检查当前工作区后端改动"}'
```

没有执行 Maven 构建、测试或关键链路验证时，结果必须明确写入 `not_run`，不能把未验证状态描述为通过。

## 8. 代码审查

正式代码审查必须切换到对应审查角色，并选择目标平台或后端服务：

```powershell
teamai.cmd roles set frontend-review
teamai.cmd projects set frontend-mobile
teamai.cmd pull --force
```

### 前端审查

```powershell
teamai.cmd workflow start vibotcode-frontend-review --driver local
```

也可以显式指定审查范围与需求：

```powershell
teamai.cmd workflow start vibotcode-frontend-review `
  --driver local `
  --inputs '{"scope":"origin/pre...HEAD","requirements":"需求与验收条件","context":"补充背景"}'
```

前端问题级别统一为：

- `MustFix`：合入前必须修复。
- `ShouldFix`：应修复，未修复需要给出明确理由。
- `NiceToHave`：非阻断改进建议。

### 后端审查

```powershell
teamai.cmd roles set backend-review
teamai.cmd projects set center-platform
teamai.cmd pull --force
teamai.cmd workflow start vibotcode-backend-review `
  --driver local `
  --inputs '{"scope":"当前分支与目标分支差异","requirements":"需求与验收条件","context":"补充背景"}'
```

后端问题级别统一为 `P1 / P2 / P3`。每条发现必须包含文件与行号或精确位置、触发场景、影响和修复方向。

审查输出以问题为先；没有发现时应明确说明，并列出仍未覆盖的测试或环境风险。

## 9. Workflow 启动约束

官方 TeamAI CLI `0.31.0` 支持 Workflow 的 `invoke` 调用策略和自动生成调用 Skill。

使用规则：

- 写入代码的后端开发 Workflow 使用 `invoke: ask`，需要成员确认后才能从 Agent 会话启动。
- 自检和代码审查 Workflow 使用 `invoke: allow`，但步骤显式使用 `workspace: read-only`，不允许修改业务代码。
- 可在独立终端使用 `--driver local` 执行，也可按 `--describe` 输出的说明使用当前 Agent 会话驱动。
- 正式执行前可使用 `--describe` 检查定义和输入。

示例：

```powershell
teamai.cmd workflow start --describe vibotcode-frontend-review --driver local
```

在当前 Agent 会话中驱动只读自检或审查：

```powershell
teamai.cmd workflow start --describe vibotcode-self-check --driver skill
teamai.cmd workflow start vibotcode-self-check `
  --driver skill `
  --inputs '{"task":"描述本次前端改动"}'
```

后端开发使用 `invoke: ask`。Agent 必须先展示 `--describe` 结果并取得成员确认，确认后才能带 `--confirmed` 启动：

```powershell
teamai.cmd workflow start --describe vibotcode-backend-development --driver skill
teamai.cmd workflow start vibotcode-backend-development `
  --driver skill `
  --confirmed `
  --inputs '{"task":"实现具体后端需求并说明验收条件"}'
```

成员也可以始终在独立终端使用 `--driver local`；此时不需要由 Agent 代为声明确认。

## 10. 资源证据与适用边界

使用 TeamAI 资源时遵循以下证据顺序：

1. 目标仓库的需求、配置、接口契约和相邻代码。
2. 平台或框架官方文档以及当前运行时行为。
3. 团队 Rules、Skills 和项目画像。
4. 社区通用工程实践。
5. Learnings 和参考模板，只作为线索，必须回到当前代码验证。

TeamAI 不替代业务仓库自身的 ESLint、Prettier、commitlint、Maven、测试和构建配置。仓库已有命令是实际质量门禁；TeamAI 负责补充流程、审查维度与团队上下文。

## 11. 创建和发布团队资源

TeamAI CLI `0.31.0` 负责发现、校验、分发和发布资源，但没有 `teamai.cmd skill create` 这类脚手架命令。

创建资源时需要区分：

- **生成内容**：由成员手工编写，或让 Codex 等 Agent 按团队要求生成。
- **发布内容**：由 `teamai.cmd push` 放入正确 namespace、创建分支并发起 Pull Request。
- **分发内容**：Pull Request 合并后，由成员执行 `teamai.cmd pull` 或通过会话启动 Hooks 获取。

### 11.1 查看 CLI 自带的 Skill 指引

`teamai.cmd skill` 用于查看已安装 Skill 和 CLI 内置指引，不用于创建团队 Skill：

```powershell
teamai.cmd skill list
teamai.cmd skill get core
teamai.cmd skill get core --full
teamai.cmd skill show <skill名称>
teamai.cmd skill path teamai
```

`teamai.cmd skill get` 返回的内容与当前 CLI 版本一致，遇到 TeamAI 命令或发布流程问题时应优先读取。

### 11.2 创建一个新 Skill

Codex 会读取 `$HOME\.codex\skills` 和 `$HOME\.agents\skills`。团队成员自己的草稿建议放在 `$HOME\.codex\skills`，不要直接修改 TeamAI 已投递到 `$HOME\.agents\skills` 的副本。

目录结构：

```text
$HOME/.codex/skills/<skill-name>/
├─ SKILL.md
└─ references/             # 可选，放按需读取的详细材料
```

最小 `SKILL.md`：

```markdown
---
name: example-skill
description: 说明何时使用该 Skill，以及它解决什么问题。
---

# Example Skill

1. 先读取目标仓库事实和约束。
2. 按步骤完成任务。
3. 执行验证并报告未验证项。
```

也可以在 Codex 中使用可用的 `$skill-creator` 辅助生成或整理 Skill。该能力负责生成内容，不替代 TeamAI 的 namespace、健康检查和 Pull Request 流程。

创建后先检查本地发现结果：

```powershell
teamai.cmd list skills --source local
teamai.cmd skill show example-skill
```

发布到角色 namespace：

```powershell
teamai.cmd push `
  --skill "$HOME\.codex\skills\example-skill" `
  --role frontend
```

发布到项目或平台 namespace：

```powershell
teamai.cmd push `
  --skill "$HOME\.codex\skills\example-skill" `
  --project frontend-mini-program
```

只有所有角色都必须获取的资源才能使用 `--shared`：

```powershell
teamai.cmd push `
  --skill "$HOME\.codex\skills\example-skill" `
  --shared
```

`--role`、`--project` 和 `--shared` 表示发布位置，不能凭方便随意选择。官方 `0.31.0` 使用 Role 与 Project 并集；角色用于职责能力，项目用于平台或服务上下文。跨领域资源必须放在对应审查或开发角色 namespace，不能依赖 Project 做交集裁剪。

### 11.3 创建其他资源

| 资源 | 推荐位置 | 创建与发布方式 |
| --- | --- | --- |
| Skill | `skills/<namespace>/<name>/SKILL.md` | 本地创建后 `teamai.cmd push --skill`，或在团队仓库分支直接添加 |
| Rule | `rules/<namespace>/<name>.md`，或含 `RULE.md` 的目录 | 在团队仓库分支创建；目录型 Rule 可带 checklist、示例等辅助文件 |
| Agent | `agents/<namespace>/<name>.yaml` | 在团队仓库分支创建；名称必须与文件名一致 |
| Workflow | `workflows/<namespace>/<name>.yaml` | 在团队仓库分支创建，并执行解析和 `--describe` 验证 |
| Doc | `docs/<namespace>/<name>.md` | 在团队仓库分支创建，或通过知识导入流程生成 |
| Learning | `learnings/<namespace>/<name>.md` | 通过团队经验贡献或导入流程生成，并保留证据来源 |

官方 `0.31.0` 没有通用的 `teamai.cmd push --file/--path` 命令。除 Skill 外的资源，以及多个互相依赖的文件、manifest 或 namespace 调整，都应直接在团队仓库独立分支修改，完成 branch health 和实际 pull 验证后通过 Pull Request 发布。

### 11.4 导入已有规则和知识

从本机已安装 Agent 工具导入 Rules：

```powershell
teamai.cmd import --from-tools
```

从本地或远程代码仓库生成代码知识：

```powershell
teamai.cmd import --dir <本地仓库目录>
teamai.cmd import --from-repo <Git仓库地址>
```

导入结果需要人工确认。自动分类只能作为候选，不能跳过敏感信息检查、业务事实核对和 namespace 选择。

### 11.5 新增 Role 或 Project

CLI 提供基础维护命令：

```powershell
teamai.cmd roles add <role-id> `
  --namespaces common,<namespace> `
  --description "角色说明"

teamai.cmd projects add <project-id> `
  --namespaces common,<namespace> `
  --name "显示名称" `
  --description "项目说明"
```

本仓库不允许仅执行命令就直接发布。新增 Role、Project 或 namespace 后，还必须人工检查 `manifest/roles.yaml`、`manifest/projects.yaml`、`scripts/workspace-profiles.json`、README 组合表和实际 pull 隔离结果。场景组合只在该 JSON 中维护，Node、CMD 和 PowerShell 入口不得各自复制映射。

前端新增业务仓库时通常不新增 Project，应继续映射到 `frontend-pc`、`frontend-mobile` 或 `frontend-mini-program`。只有出现新的运行平台且现有平台规则不能覆盖时，才评估新增前端 Project。

### 11.6 Workflow 自动生成的 Skill

TeamAI `0.31.0` 可以为声明 `invoke: allow` 或 `invoke: ask` 的 Workflow 自动生成调用 Skill。该 Skill 由 `teamai.cmd pull` 维护，不应手工编辑或使用 `teamai.cmd push --skill` 发布；应该修改 Workflow 本身。

当前仓库的只读自检和审查 Workflow 使用 `invoke: allow`，后端开发 Workflow 使用 `invoke: ask`。成员可以先执行 `teamai.cmd workflow start --describe <workflow> --driver skill`，按输出决定是否从 Agent 会话启动；也可以始终使用 `--driver local`。

### 11.7 发布前检查

新资源或资源修改至少完成以下检查：

1. 名称、目录、frontmatter 和内部引用有效。
2. 执行 `npm run check`，确认 namespace、目录、Profile、跨平台脚本和 MCP 预设一致。
3. 合法组合能拉取资源，错误组合不能获得执行能力。
4. Workflow 能解析，输入、Agent 和输出绑定正确。
5. 没有凭据、内部地址、个人信息或项目专属业务字段泄漏到通用资源。
6. 来源和适用边界已记录到 `docs/vibotcode/resource-provenance.md`。
7. `teamai.cmd review --branch <分支> --json` 返回 `fail = 0`，且所有 warning 都已逐条确认。

当前官方 `0.31.0` 对完整的 `rules/teamai-recall/` 覆盖报告 1 条结构说明 warning：目录由 `RULE.md` 定义为一个文件夹 Rule，`block.md` 和 `block-direct.md` 是该资源的配套文件，不再作为独立 Rule 读取；这与官方按 Host 能力选择指令块的投递机制一致。CLI 还会对每个使用 `invoke` 的 Workflow 报告一条向后兼容 warning，因为低于 `0.28.0` 的 CLI 会丢弃这类 Workflow。本仓库当前预期结果为 `0 fail / 7 warn / 0 info`：1 条必须是上述 recall 文件夹结构说明，另外 6 条必须只指向现有 6 个 Workflow 的 `invoke` 最低版本提醒。出现其他 warning 或任意 fail 时禁止发布。

Pull Request 合并后，消费端执行：

```powershell
teamai.cmd pull --force
teamai.cmd doctor
teamai.cmd list skills --source repo
```

## 12. 常见问题

### 没有看到预期的 Skill、Agent 或 Workflow

```powershell
teamai.cmd roles list
teamai.cmd projects list
teamai.cmd pull --force
teamai.cmd doctor
```

确认 Role 和 Project 属于合法组合，并重新打开 Agent 会话。

### Rules 没有生效

检查 Codex 项目信任和 TeamAI Hooks 信任。完成信任后必须新建会话；仅重新执行 `pull` 不会让已经打开的会话重新注入 Rules。

### Workflow 报 invoke denied

先执行 `teamai.cmd pull --force`，确认当前 Role/Project 能获得该 Workflow，再用 `teamai.cmd workflow start --describe <workflow> --driver skill` 查看启动要求。`invoke: ask` 的 Workflow 必须由成员明确确认后使用 `--confirmed`；也可在独立终端改用 `--driver local`。如果 Workflow 在当前角色下显示 `not runnable`，不要绕过隔离，应切换到合法角色和项目组合。

### 前端加载了错误的平台规则

重新选择真实运行平台并强制拉取：

```powershell
teamai.cmd projects set frontend-mobile
teamai.cmd pull --force
```

### 团队仓库更新后本地没有变化

确认 GitHub SSH 权限和远端地址，然后执行：

```powershell
teamai.cmd pull --force
teamai.cmd status
```

### Windows 报 Filename too long

启用 Git 长路径支持后重新执行接入或拉取：

```powershell
git config --global core.longpaths true
teamai.cmd pull --force
```

如果失败发生在首次 `init` 的 TeamAI 仓库 clone 阶段，修正配置后重新执行原接入命令。

## 13. 团队仓库维护规则

维护 TeamAI 资源时：

1. 在独立分支修改，禁止直接向主分支推送未经验证的资源。
2. 保持前端开发、前端审查、后端开发和后端审查 namespace 隔离。
3. 前端按 PC、移动 Web、小程序平台建模，不新增业务项目名 namespace。
4. 后端项目专属知识只进入对应服务 namespace。
5. 修改 Workflow 后验证解析、输入绑定、Agent 引用和 `--describe`。
6. 修改角色、项目或 namespace 后验证合法组合与错误组合的实际 pull 结果。
7. 发布前执行 TeamAI branch health，确保 `0 fail / 7 warn / 0 info`；warning 只能是已记录的 1 条 recall 文件夹结构说明和 6 条 `invoke` 最低版本提醒。
8. 通过 Pull Request 评审后再合入和发布。

分支检查示例：

```powershell
cd <vibotcode-teamai目录>
teamai.cmd review --branch <待检查分支> --json
```

修改资源来源、官方依据或参考仓库快照时，同步更新：

`docs/vibotcode/resource-provenance.md`

TeamAI 0.31.0 的配置验收结论记录在：

`docs/vibotcode/teamai-v031-acceptance.md`

## 14. 仓库目录

```text
agents/       角色 Agent
agentsmd/     通过 Session Hook 注入的共享工作协议与项目上下文
docs/         团队约定、平台画像、项目画像和来源追踪
learnings/    可复用经验；使用前必须结合当前代码复核
manifest/     角色和项目 namespace 映射
rules/        自动注入的强约束与检查规则
scripts/      工作区接入、按会话 MCP 预设、Node 主入口及跨平台启动脚本
skills/       开发、审查和验证方法
workflows/    可显式启动的开发、自检和审查流程
teamai.yaml   团队仓库与投递策略
```

业务事实或规则发生变化时，优先修改对应 Rule、Skill 或 Doc；README 只维护稳定的接入方式、使用规则和操作入口。
