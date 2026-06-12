# @teams-logger/example-vue

A Vite + Vue 3 playground for [`@teams-logger/vue`](../../packages/vue). It exercises the whole adapter:
the plugin's automatic error capture, the `useTeamsLogger()` composable, the card templates, and
redaction.

## Run

From the repo root:

```bash
pnpm --filter @teams-logger/example-vue dev
```

Then open the printed URL, paste your **Teams workflow webhook URL** into the config panel, and press
**Apply & reload**. Until a webhook is set, logging is disabled (the app still runs).

## What you can try

- **Custom logs** — fire `log.debug/info/warn/error()` with a JSON fields payload. The default
  payload includes a `password` field to show redaction in action.
- **Automatic capture** — throw inside a component (caught by `app.config.errorHandler`), throw an
  uncaught `window` error, or reject a promise (both caught when `captureGlobalErrors` is on).
- **Card templates** — switch between `default`, `compact` and `detailed` and reload to compare the
  cards that land in Teams.
- **Levels** — change the minimum level and confirm lower-level messages are dropped.

The **Activity** panel shows local actions plus `onSend` / `onError` results from the logger.
