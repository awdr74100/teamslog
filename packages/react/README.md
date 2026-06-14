# @teams-logger/react

> React adapter for [teams-logger](https://github.com/awdr74100/teams-logger): a provider, hook and error boundary that report React errors and custom logs to a Microsoft Teams workflow webhook as Adaptive Cards.

This package wraps [`@teams-logger/core`](https://www.npmjs.com/package/@teams-logger/core). Wrap your app in `<TeamsLoggerProvider>`, add a `<TeamsLoggerErrorBoundary>` to capture render errors, and use the `useTeamsLogger()` hook for custom logging anywhere in the tree.

- **Automatic error capture** — `<TeamsLoggerErrorBoundary>` reports render errors (with the React component stack) and, in the browser, uncaught `window` errors and unhandled promise rejections.
- **StrictMode-safe** — global error listeners are attached in an effect and removed on unmount, so double-mounting never leaks handlers.
- **All of core's reliability** — batching, retries, dedupe, redaction, queue back-pressure and flush-on-exit.

## Install

```bash
pnpm add @teams-logger/react
```

`react` (>= 18) is a peer dependency; `@teams-logger/core` is bundled as a dependency.

## Quick start

```tsx
import {
  createTeamsLogger,
  TeamsLoggerProvider,
  TeamsLoggerErrorBoundary,
} from '@teams-logger/react';
import { createRoot } from 'react-dom/client';
import App from './App';

// Create the logger once, outside render.
const logger = createTeamsLogger({
  webhook: 'https://prod-00.westus.logic.azure.com/workflows/...', // Teams workflow webhook URL
  appName: 'storefront',
  level: 'info',
});

createRoot(document.getElementById('root')!).render(
  <TeamsLoggerProvider logger={logger}>
    <TeamsLoggerErrorBoundary fallback={<p>Something went wrong.</p>}>
      <App />
    </TeamsLoggerErrorBoundary>
  </TeamsLoggerProvider>,
);

// `logger` is also a logger you can call directly, e.g. outside the component tree.
logger.info('app booted');
```

## Logging from components

```tsx
import { useTeamsLogger } from '@teams-logger/react';

function CheckoutButton() {
  const log = useTeamsLogger();
  return (
    <button onClick={() => log.info('Checkout started', { cartId: 'c-1024' })}>Checkout</button>
  );
}
```

## Error boundary

`<TeamsLoggerErrorBoundary>` catches render errors in its subtree, reports them with the component stack, and renders a fallback. The `fallback` can be a node or a function that receives the error and a `reset` callback:

```tsx
<TeamsLoggerErrorBoundary
  fallback={(error, reset) => (
    <div role="alert">
      <p>{error.message}</p>
      <button onClick={reset}>Try again</button>
    </div>
  )}
>
  <Dashboard />
</TeamsLoggerErrorBoundary>
```

It uses the logger from the nearest `<TeamsLoggerProvider>` by default; pass a `logger` prop to use it standalone.

## Props

### `TeamsLoggerProvider`

| Prop                  | Type      | Default | Description                                                               |
| --------------------- | --------- | ------- | ------------------------------------------------------------------------- |
| `logger`              | `Logger`  | —       | The logger from `createTeamsLogger` (**required**).                       |
| `captureGlobalErrors` | `boolean` | `true`  | Capture uncaught `window` errors and unhandled rejections (browser only). |

### `TeamsLoggerErrorBoundary`

| Prop       | Type                                       | Default      | Description                                   |
| ---------- | ------------------------------------------ | ------------ | --------------------------------------------- |
| `fallback` | `ReactNode \| (error, reset) => ReactNode` | —            | Rendered after an error is caught.            |
| `logger`   | `Logger`                                   | from context | Override the logger to report to.             |
| `fields`   | `Record<string, unknown>`                  | —            | Extra fields attached to the reported record. |
| `onError`  | `(error, info) => void`                    | —            | Called after the error is reported.           |

## Card appearance

Pick a built-in card template (re-exported from core, no second import needed) or pass your own `CardRenderer`:

```tsx
import { createTeamsLogger, compactCard } from '@teams-logger/react';

const logger = createTeamsLogger({ webhook, renderCard: compactCard });
```

`defaultCard`, `compactCard` and `detailedCard` are available; see [`@teams-logger/core`](https://www.npmjs.com/package/@teams-logger/core#card-appearance) for the full rundown.

## License

[MIT](./LICENSE)
