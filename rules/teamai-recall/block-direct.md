## Team Knowledge Recall (teamai)

> **Self-exemption:** If this instruction is ever read by the `teamai-recall` subagent, do not invoke recall again; perform the assigned search directly.

### Mandatory project knowledge recall

Before answering a project knowledge, architecture, inventory, or explanation question, you **MUST** run a direct team knowledge search:

```bash
teamai recall "<3-6 high-signal Chinese and English project terms>"
```

This mandatory trigger includes inventories of modules, pages, components, services, Workflows, integrations, low-code or visualization capabilities; responsibility, purpose, entry points and behavior; callers, callees, call chains, data flow, runtime flow and orchestration; extension mechanisms, protocols, contracts, ownership and boundaries; and historical implementation experience, incidents, tradeoffs and repository conventions.

项目知识问答必须先执行 `teamai recall`，包括模块、页面、组件、服务、Workflow、集成的盘点，以及职责、用途、入口、调用链、编排、扩展、协议、契约、边界和历史经验。

Do not skip because the question is read-only, asks “what exists”, or local files may contain part of the answer. For these project questions, skip only when the user explicitly forbids TeamAI recall, recall is unavailable after a real attempt, or the question is clearly unrelated to the team's projects.

### Ordinary work

Before code changes, debugging, or design decisions, you **SHOULD** run `teamai recall` unless the user already supplied complete context, the change is trivial and local, or the task is outside team knowledge coverage. These ordinary-task skips never override the mandatory project-knowledge trigger.

Use bilingual high-signal terms when Chinese and English differ, and keep identifiers, product names, paths, APIs, versions, and error codes unchanged. Read the returned source files for their full evidence.

If the output contains `Nothing was searched:`, show that line instead of concluding there is no team knowledge. If it contains `Recall skips the older index`, relay the warning because that scope was not searched.
