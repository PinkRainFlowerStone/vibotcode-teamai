# Team Learning Publication Governance

## 1. Prepare a local candidate

- Apply this rule to manual sharing, `teamai-share-learnings`, friction-reminder fallback, and Learning extraction from another Session.
- First prepare a local candidate containing a draft title, applicability scope, and concise Context/Solution/Lessons content. A generated title is only a draft and is not the canonical identity.
- Do not run `teamai contribute`, return a file to a Workflow contribute step, push a Learning branch, or perform another remote publication action during this phase.

## 2. Review existing knowledge

- Before publication, recall and inspect Learning entries about the same subject. Prefer updating or merging into one canonical Learning instead of publishing near-duplicates.
- Classify the candidate as one of four states: local candidate, canonical update, new independent Learning, or remote publication.
- If a canonical Learning already covers the same title and applicability scope, treat the change as a canonical update. Do not run `teamai contribute`: it always creates a new filename and leaves both versions eligible for Recall.
- A canonical update must use an explicit `teamai-learnings` or `learning-maintenance/*` checkout and the controlled `vibotcode-teamai-learning update` path. The resulting diff replaces the canonical content and removes merged duplicates before any maintainer commit or push.
- Use `SUPERSEDES` only when two independently useful Learnings must coexist because their boundaries differ and the history has audit value. It is not the default mechanism for an ordinary revision or a same-title version chain.
- Record whether the candidate replaces, merges with, references, or conflicts with existing knowledge. When multiple independent files must remain, use `SUPERSEDES`, `REFERENCES`, or `CONFLICTS_WITH` in frontmatter to express the relationship.

## 3. Obtain explicit user confirmation

- Before any remote publication, show the user at least the proposed canonical title, applicability scope, and relationship decision.
- Applicability scope must state the repository or project, platform or runtime, module or component, and applicable and non-applicable boundaries when relevant.
- Publication requires explicit user confirmation. Silence, a generated draft, an earlier request to analyze the session, or an unattended run is not confirmation.
- For `teamai-share-learnings`, complete this confirmation inside the interactive `learning` step or its person-controlled approval before `contribute`. Use `--hitl person`; do not use `--auto-approve` for Learning publication approval.

## 4. Write confirmed changes back

- If the user changes the name, scope, relationship, or content, update the candidate filename, frontmatter title and relations, Context, body boundaries, and recall terminology before requesting publication approval.
- The file passed to `teamai contribute` or returned to the Workflow must match the final confirmed identity and scope. Never publish the AI's earlier title after the user renamed it.

## 5. Validate retrieval and boundaries

- Verify that title, Context, and body naturally cover representative user terminology and relevant synonyms without mechanical keyword stuffing.
- Run representative `teamai recall --check` queries and full `teamai recall` queries. Confirm the intended Learning is returned, near-duplicates do not displace it, and unrelated scopes are not claimed.
- Recall validation is evidence for approval, not a replacement for user confirmation.

## 6. Publish only the confirmed candidate

- Only after confirmation, write-back, relationship review, duplicate-title audit, and recall validation may the attended flow publish.
- For a new independent Learning, the attended flow may run `teamai contribute` or allow the Workflow `contribute` step to proceed.
- For a canonical update, never call `teamai contribute`. A maintainer applies the confirmed candidate with `vibotcode-teamai-learning update --apply`, reviews the Learning branch diff, runs `vibotcode-teamai-learning audit`, then separately approves commit and push.
- A friction-reminder fallback follows the same phases before direct contribution.
- When extracting from another Session, use `teamai session show <session> --source <source>` only to gather evidence; the current user must still confirm the candidate identity and scope.
- Unattended flows may prepare and preserve a local candidate, but must stop before publication and report the confirmation still required.
