# teams-logger

> Reliably report errors and custom logs from Vue / React / Next / Nuxt apps to Microsoft Teams.

teams-logger is a set of error-reporting and lightweight logger tools built for frontend frameworks. Messages are delivered to a Microsoft Teams **Workflow webhook** as **Adaptive Cards** and shown in the channel. Setup is minimal: drop in a one-line plugin to capture global errors, and send arbitrary messages on demand through a composable.

## Packages

| Package                                 | Description                                                                                        | Status         |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------- |
| [`@teams-logger/core`](packages/core)   | Framework-agnostic core: webhook transport, Adaptive Card building, queue/retry, dedupe, redaction | ✅ In progress |
| [`@teams-logger/vue`](packages/vue)     | Vue plugin + `useTeamsLogger()` composable                                                         | ✅ In progress |
| [`@teams-logger/react`](packages/react) | `<TeamsLoggerProvider>` + `<TeamsLoggerErrorBoundary>` + `useTeamsLogger()`                        | ✅ In progress |
| `@teams-logger/next`                    | Next.js (App / Pages Router) integration                                                           | Planned        |
| `@teams-logger/nuxt`                    | Nuxt module                                                                                        | Planned        |

## Design principles

- **Zero runtime dependencies**: core uses only the native `fetch`.
- **Reliability first**: batched queue delivery, 429 backoff retries, and per-error dedupe throttling to avoid dropped or spammed messages.
- **Secure by default**: configurable field redaction keeps sensitive data out of the channel.
- **Non-blocking**: messages are always fire-and-forget, so failures never affect users.

## Development

```bash
pnpm install
pnpm build       # bundle all packages with tsdown
pnpm test        # vitest
pnpm check       # lint + format + typecheck + knip + test
```

Tech stack: pnpm monorepo · tsdown · TypeScript · oxlint · oxfmt · knip · vitest · bumpp · lefthook.

## License

[MIT](LICENSE)
