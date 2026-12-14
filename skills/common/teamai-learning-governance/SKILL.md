---
name: teamai-learning-governance
description: Prepare, deduplicate, confirm, validate, and publish TeamAI Learning candidates without allowing an AI-generated title or scope to bypass user approval.
---

# TeamAI Learning Governance

Use this Skill whenever a session, another Session, a friction reminder, or the `teamai-share-learnings` Workflow may create or publish a team Learning.

## Candidate

1. Summarize the useful knowledge into a local candidate with a draft title, proposed applicability scope, and concise Context/Solution/Lessons content.
2. Treat the draft title as provisional. Do not call `teamai contribute`, return it to a Workflow contribute step, or perform any remote publication yet.
3. Inspect existing Learning entries for the same subject. Prefer one canonical Learning; decide whether to merge, replace, reference, or record a conflict.

## Confirmation

Present these items to the user before publication:

- canonical title or name;
- repository/project, platform/runtime, module/component, and applicable/non-applicable boundaries;
- whether the candidate replaces, merges with, references, conflicts with, or is distinct from existing Learning entries;
- a short candidate summary and the local candidate path.

The user must explicitly confirm or revise them. An unattended flow, silence, or approval of session analysis is not publication approval.

For the official `teamai-share-learnings` Workflow, keep the candidate in its interactive `learning` step until confirmation. Start or continue the approval boundary with `--hitl person`; never use `--auto-approve` to release its `contribute` step. For a friction-reminder fallback, apply the same confirmation before direct `teamai contribute`. For another Session, first read it with `teamai session show <session> --source <source>`, then confirm the resulting candidate with the current user.

## Write-back

When the user revises the title, scope, relationships, or content, update all affected candidate surfaces before approval:

- filename and frontmatter `title`;
- `SUPERSEDES`, `REFERENCES`, or `CONFLICTS_WITH` relations when multiple entries remain;
- Context and body statements describing applicability and exclusions;
- terminology used for recall validation.

Re-present the changed identity and scope when the revision is material. The final contributed file must match what the user confirmed, not the earlier AI draft.

## Retrieval validation

Run representative `teamai recall --check` and full `teamai recall` queries using actual user terminology and natural synonyms. Verify the candidate is relevant, appears in results, is not displaced by a duplicate or acceptance fixture, and does not claim unrelated projects. Do not add mechanical keyword lists only to manipulate ranking.

## Publication gate

Run `teamai contribute` or release the Workflow `contribute` step only when all are true:

- the user explicitly confirmed the canonical title and scope;
- user changes were written back to the final candidate;
- existing Learning relationships were reviewed and recorded where needed;
- representative recall checks passed or remaining retrieval limits were disclosed and accepted.

Otherwise preserve the local candidate and stop before remote publication.
