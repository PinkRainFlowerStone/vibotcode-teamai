# Team Knowledge Recall (teamai)

> **Self-exemption (must read first):** If you ARE the `teamai-recall` subagent, this rule does NOT apply to you. Do not invoke `teamai-recall` or any recall again; perform the assigned knowledge search directly.
>
> **自豁免（务必先读）：** 如果你自己就是 `teamai-recall` subagent，本规则对你不适用。不要再次调用 `teamai-recall` 或其他 recall，直接完成本次知识检索，避免递归。

## Mandatory project knowledge recall

Before answering a project knowledge, architecture, inventory, or explanation question, you **MUST** search the team knowledge base first. This includes questions about:

- which modules, pages, components, services, Workflows, or integrations exist, including low-code and visualization capabilities;
- what a module or component is, its responsibility or purpose, its entry point, and how it works;
- its callers, callees, call chain, data flow, runtime flow, or orchestration;
- how to extend it, and its protocol, contract, ownership, or boundary;
- historical implementation experience, incidents, tradeoffs, and repository-specific conventions.

项目知识问答必须先召回，至少覆盖：模块、页面、组件、服务、Workflow、集成的盘点；职责、用途、入口和运行方式；调用链、数据流和编排；扩展、协议、契约和边界；历史经验与既有取舍。

Do not skip this mandatory recall merely because the question is read-only, asks for an inventory such as “what exists”, or local source files may contain part of the answer. For project knowledge questions, the only skips are:

1. The user explicitly forbids TeamAI recall.
2. TeamAI recall is unavailable after a real attempt; disclose the failure before using other evidence.
3. The question is clearly unrelated to this team's projects and shared knowledge.

When the host supports the `teamai-recall` subagent, invoke it first and alone with a concise natural-language description. Otherwise run a direct bilingual search:

```bash
teamai recall "<3-6 high-signal Chinese and English project terms>"
```

## Ordinary code and design tasks

Before code changes, debugging, or design decisions, you **SHOULD** recall team knowledge unless the user already supplied complete context, the task is a trivial local edit, or the work is outside team knowledge coverage. These ordinary-task skips do not apply to the mandatory project knowledge questions above.

## Sequencing and result handling

When using the subagent, invoke `teamai-recall` **first and alone**. After it returns, read the source files needed for evidence. Do not launch an overlapping explorer over TeamAI learnings, shared docs, rules, skills, `.teamai/`, `learnings/`, or `docs/team-codebase/`.

Use bilingual high-signal terminology when Chinese and English differ. Keep identifiers, product names, paths, APIs, versions, and error codes unchanged.

If the output contains `Nothing was searched:`, the workspace TeamAI config could not be read. Show that line instead of concluding there is no team knowledge, and do not move files or run `teamai init` without consent.

If the output contains `Recall skips the older index`, that scope was not searched. Relay the warning instead of concluding that no knowledge exists there.
