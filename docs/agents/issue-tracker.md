# Issue tracker: GitHub

Read and publish tickets in `the-inconvenience-store/themer`. Use `gh --repo the-inconvenience-store/themer` on commands that accept `--repo`; use the explicit repository path for `gh api`.

- Fetch: `gh issue view <number> --json number,title,body,labels,comments`.
- List: `gh issue list` with the appropriate `--state` and `--label` filters.
- Publish: `gh issue create --title "..." --body-file <file>`.
- Comment or close: `gh issue comment <number> --body-file <file>`, then `gh issue close <number>` when closing.
- Labels: compare the required strings against `gh label list` before a labelled write. Ask before creating missing labels.

**PRs as a request surface: no.**

## Wayfinding operations

- Create the map issue with `wayfinder:map` and child issues with `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, or `wayfinder:task`.
- Use GitHub sub-issues and native blocked-by dependencies. If the installed `gh` lacks the flags in `gh issue create --help` or `gh issue edit --help`, use `gh api` against the repository's issue endpoints. Use body links only if the tracker cannot represent the relationship.
- List the map's open children. Exclude assigned children and those with open blockers; take the first remaining child in map order.
- Claim with `gh issue edit <number> --add-assignee @me`. Resolve with a comment, close the issue, and link the decision from the map.
