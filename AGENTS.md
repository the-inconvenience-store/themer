## Agent skills

### Issue tracker

Read or publish tickets in GitHub Issues for `the-inconvenience-store/themer`. See `docs/agents/issue-tracker.md`.

### Triage labels

Resolve triage roles before applying labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: consult the glossary and relevant ADRs before domain work. See `docs/agents/domain.md`.

## Template architecture

Add or change themes through template files. Keep all app-specific mappings, output layout, and validation in the template. A new target must not need a code change, a registration entry, or a renderer named for the app.

If a template cannot express its output, add a format-level primitive that works for any target. Prove it with a user-authored template for a target the engine has never heard of. The engine resolves data and renders it; it does not execute template content.

## Development guardrails

Use the Bun version pinned in `package.json`. Run `bun install --frozen-lockfile`, then `git config --local core.hooksPath .githooks` once per checkout.

- `bun run format` fixes formatting; `bun run format:check` checks it.
- Run `bun run lint`, `bun run typecheck`, `bun test`, and `bun audit` before handoff.
- Pre-commit checks staged source and config without auto-fixing. Use Conventional Commits, for example `chore: bootstrap guardrails`.
