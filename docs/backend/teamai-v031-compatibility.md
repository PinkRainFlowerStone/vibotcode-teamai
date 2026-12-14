# TeamAI v0.31.0 Backend Compatibility

This note records the backend resource audit against the published TeamAI CLI `v0.31.0`. The upgrade changes the supported CLI and shared recall delivery; it does not change the eight backend services' architecture or business contracts.

## Stable resource contract

- Skills use `SKILL.md` frontmatter; canonical agents use YAML; rules and docs remain Markdown resources in declared namespaces.
- Workflows use `schemaVersion: v1alpha1`, declared inputs and `defaults.inputs`, explicit `invoke`, one action per step, named agents and typed outputs.
- Backend development keeps `workspace: new`; verification, self-check and review remain read-only and report commands, evidence, omitted checks and residual risk.
- Role and Project namespaces are merged. `backend` and `backend-review` remain separate roles; Projects provide only service context.

## 0.31.0 changes relevant to this repository

- Windows workspace partition naming now prefers read-only directory-name case detection before a write probe. This prevents Codex read-only or workspace-write sandboxes from misclassifying a valid workspace as corrupt.
- Team recall overrides are folder resources under `rules/teamai-recall/`. The repository provides the required `RULE.md`, `block.md`, and `block-direct.md`; Codex receives the subagent block while tools without a recall subagent receive the equivalent direct block.
- The setup entry validates `doctor --json`, the active partition from `status --all`, and a recall smoke query before reporting completion.
- User-scope inheritance is automatic and non-blocking. A backend workspace does not require a separate user-scope initialization.

## Backend boundary

The supported services remain `center-platform`, `center-gateway`, `center-point`, `center-vip`, `center-manage`, `center-mall`, `center-chain`, and `xxl-job`. Their MVC, WebFlux, COLA and customized scheduler boundaries continue to come from the service-specific Rules, Docs, POMs and current source.
