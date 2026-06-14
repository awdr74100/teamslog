# Examples

Runnable playgrounds for the teams-logger adapters. One folder per framework, each a private Vite app
that consumes the workspace adapter directly:

| Folder           | Package                       | Adapter               |
| ---------------- | ----------------------------- | --------------------- |
| `examples/vue`   | `@teams-logger/example-vue`   | `@teams-logger/vue`   |
| `examples/react` | `@teams-logger/example-react` | `@teams-logger/react` |

> Adding a new adapter? Mirror this layout: `examples/<framework>/`, a private package named
> `@teams-logger/example-<framework>`, depending on its adapter via `workspace:*`. Keep the same
> playground shape (config panel + level buttons + error triggers + event log) so they feel
> consistent.

Each example is excluded from the repo's build/typecheck/lint/knip gate (it is a demo, not a
shipped package) and is run on its own:

```bash
pnpm --filter @teams-logger/example-vue dev
```
