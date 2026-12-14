## Team Knowledge Recall (teamai)

> **Self-exemption (must read first):** If you ARE the `teamai-recall` subagent, this block does NOT apply to you. Do not invoke `teamai-recall` or any recall again; perform the assigned knowledge search directly.
>
> **自豁免（务必先读）：** 如果你自己就是 `teamai-recall` subagent，本规则对你不适用。不要再次调用 recall，直接完成知识检索，避免递归。

### Mandatory project knowledge recall

Before answering a project knowledge, architecture, inventory, or explanation question, you **MUST** invoke the `teamai-recall` subagent **first and alone**. This mandatory trigger includes:

- inventories of modules, pages, components, services, Workflows, integrations, low-code capabilities, or visualization capabilities;
- what something is, its responsibility or purpose, entry point, and how it works;
- callers, callees, call chains, data flows, runtime flows, and orchestration;
- extension mechanisms, protocols, contracts, ownership, and boundaries;
- historical implementation experience, incidents, tradeoffs, and repository conventions.

项目知识问答必须先调用 `teamai-recall`，包括模块、页面、组件、服务、Workflow、集成的盘点，以及职责、用途、入口、调用链、编排、扩展、协议、契约、边界和历史经验。

Do not skip because the question is read-only, asks “what exists”, or local files may contain part of the answer. For these project questions, skip only when the user explicitly forbids TeamAI recall, recall is unavailable after a real attempt, or the question is clearly unrelated to the team's projects.

### Ordinary work

Before code changes, debugging, or design decisions, you **SHOULD** invoke `teamai-recall` unless the user already supplied complete context, the change is trivial and local, or the task is outside team knowledge coverage. These ordinary-task skips never override the mandatory project-knowledge trigger.

The subagent returns a compact summary of relevant learnings, docs, skills, rules, and codebase knowledge. After it returns, read the source files needed for evidence. Do not launch an overlapping explorer over `.teamai/`, `learnings/`, `docs/team-codebase/`, team docs, rules, or skills.

If recall is invoked, it must be the first delegated task and run alone. Keep identifiers unchanged and add Chinese/English equivalents only where terminology differs.

If the result contains `Nothing was searched:`, show that line instead of concluding there is no knowledge. If it contains `Recall skips the older index`, relay the warning because that scope was not searched.
