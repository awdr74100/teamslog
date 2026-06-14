# @teams-logger/example-react

A Vite + React playground for [`@teams-logger/react`](../../packages/react). It exercises the whole
adapter: the error boundary's automatic capture, the `useTeamsLogger()` hook, the card templates,
and redaction.

## Run

From the repo root:

```bash
pnpm --filter @teams-logger/example-react dev
```

Then open the printed URL, paste your **Teams workflow webhook URL** into the config panel, and press
**Apply & reload**. Until a webhook is set, logging is disabled (the app still runs).

## What you can try

- **Custom logs** — fire `log.debug/info/warn/error()` with a JSON fields payload. The default
  payload includes a `password` field to show redaction in action.
- **Automatic capture** — throw inside a component (caught by `<TeamsLoggerErrorBoundary>`), throw an
  uncaught `window` error, or reject a promise (both caught when `captureGlobalErrors` is on).
- **Card templates** — switch between `default`, `compact` and `detailed` and reload to compare the
  cards that land in Teams.
- **Levels** — change the minimum level and confirm lower-level messages are dropped.

The app runs under `<StrictMode>`, so the provider's global-error listeners attach and detach twice
in dev without leaking — a live check of the adapter's teardown.

The **Activity** panel shows local actions plus `onSend` / `onError` results from the logger.
