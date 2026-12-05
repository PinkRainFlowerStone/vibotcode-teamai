# Team Knowledge Recall (teamai)

> **Self-exemption:** If you are the `teamai-recall` subagent, do not invoke recall again. Perform the assigned knowledge search directly.

## Search team knowledge before relevant work

Before starting code changes, debugging, or a design decision, you **SHOULD** invoke the `teamai-recall` subagent with a concise natural-language task description.

Before answering a project knowledge question, you **SHOULD also** invoke `teamai-recall`. This includes questions such as:

- what modules, pages, components, services, workflows, or integrations exist;
- what a module is responsible for, where its entry is, and how it works;
- who calls it, what it calls, and which data or runtime path it participates in;
- how it is extended, which protocol or contract it follows, and where its boundaries are;
- what historical implementation experience, incidents, tradeoffs, or repository-specific conventions already exist.

Read-only architecture and component questions are not exempt merely because no code change is requested. Search first, then read the returned source files when more evidence is needed.

## Skip conditions

Recall may be skipped when one of these conditions is clearly true:

1. The user already supplied the complete relevant context or named the exact file that contains the answer.
2. The answer is directly and completely available in the current local files, with no need for team history, architecture knowledge, or prior implementation experience.
3. The task is a trivial local edit that needs no additional context.
4. The request is unrelated to this team's systems and shared knowledge.

When uncertain whether a project question has prior knowledge, prefer recall. Do not launch an overlapping explorer for TeamAI learnings, shared docs, rules, skills, or codebase knowledge after recall has already returned those sources.

## Recall result handling

Use bilingual high-signal terms when Chinese and English terminology differ. Keep identifiers, product names, paths, APIs, versions, and error codes unchanged.

If the output contains `Nothing was searched:`, this project's TeamAI config could not be read. Show that line to the user instead of concluding that the team has no knowledge, and do not move files or run `teamai init` without consent.

If the output contains `Recall skips the older index`, that scope was not searched. Relay the warning instead of concluding that no knowledge exists there.
