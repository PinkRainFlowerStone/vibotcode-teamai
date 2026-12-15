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
4. Classify the path before publication:
   - **local candidate**: draft only, no remote action;
   - **canonical update**: same subject and scope already exist; update one maintained file and remove merged duplicates;
   - **new independent Learning**: genuinely different applicability boundary and independent recall value;
   - **remote publication**: a later maintainer action after confirmation and validation.

Do not use `teamai contribute` for a canonical update. The official command creates a new random filename rather than updating the old path, so an ordinary revision would remain a duplicate Recall result.

## Confirmation

Present these items to the user before publication:

- canonical title or name;
- repository/project, platform/runtime, module/component, and applicable/non-applicable boundaries;
- whether the candidate replaces, merges with, references, conflicts with, or is distinct from existing Learning entries;
- whether the final route is `canonical update` or `new independent Learning`;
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

`SUPERSEDES` is reserved for independently useful entries with different boundaries and audit value. Do not use it to preserve an older copy of an ordinary same-title revision.

## Retrieval validation

Run representative `teamai recall --check` and full `teamai recall` queries using actual user terminology and natural synonyms. Verify the candidate is relevant, appears in results, is not displaced by a duplicate or acceptance fixture, and does not claim unrelated projects. Do not add mechanical keyword lists only to manipulate ranking.

## Publication gate

For a new independent Learning, run `teamai contribute` or release the Workflow `contribute` step only when all are true:

- the user explicitly confirmed the canonical title and scope;
- user changes were written back to the final candidate;
- existing Learning relationships were reviewed and recorded where needed;
- representative recall checks passed or remaining retrieval limits were disclosed and accepted.

Otherwise preserve the local candidate and stop before remote publication.

For a canonical update, use an explicit checkout of `teamai-learnings` or a `learning-maintenance/*` branch. Run `vibotcode-teamai-learning update` first as a dry plan, then `--apply` only with the confirmed JSON decision. Review the diff and run `vibotcode-teamai-learning audit`; the tool never commits or pushes. Remote publication remains a separate maintainer approval.
