## Agent skills

### Issue tracker

Read or publish tickets in GitHub Issues for `the-inconvenience-store/themer`. See `docs/agents/issue-tracker.md`.

### Triage labels

Resolve triage roles before applying labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: consult the glossary and relevant ADRs before domain work. See `docs/agents/domain.md`.

## Development guardrails

Use the Bun version pinned in `package.json`. Run `bun install --frozen-lockfile`, then `git config --local core.hooksPath .githooks` once per checkout.

- `bun run format` fixes formatting; `bun run format:check` checks it.
- Run `bun run lint`, `bun run typecheck`, `bun test --pass-with-no-tests`, and `bun audit` before handoff. Test discovery may be empty until the first CLI feature lands.
- Pre-commit checks staged source and config without auto-fixing. Use Conventional Commits, for example `chore: bootstrap guardrails`.
