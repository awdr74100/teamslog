# @teams-logger/nuxt

> Nuxt module for [teams-logger](https://github.com/awdr74100/teams-logger): capture client, SSR and Nitro server errors and send them to a Microsoft Teams workflow webhook as Adaptive Cards.

This module wires [`@teams-logger/core`](https://www.npmjs.com/package/@teams-logger/core) into both
sides of a Nuxt app. The browser captures component and `window` errors; the Nitro server captures
request, API route and SSR render errors — each capture is independent and degrades gracefully (SPA,
SSR or hybrid).

## Install

```bash
pnpm add @teams-logger/nuxt
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@teams-logger/nuxt'],
  teamsLogger: {
    webhook: process.env.TEAMS_WEBHOOK,
    appName: 'storefront',
    level: 'info',
  },
});
```

`nuxt` (>= 3) is a peer dependency; `@teams-logger/core` is bundled.

## Webhook exposure: `public` vs `proxy`

A Teams webhook URL is a bearer credential — anyone who has it can post to your channel.

- **`mode: 'public'` (default)** — client and server post to Teams directly. Simplest, but the
  webhook ships in the client bundle. Fine for internal / authenticated apps.
- **`mode: 'proxy'`** — the webhook stays server-only; the client posts to an auto-registered route
  (`proxyRoute`, default `/api/__teams_logger`) that forwards to Teams. Use this for public-facing
  sites. Proxy mode needs a server at runtime, so it is **incompatible with a fully static build**.

```ts
teamsLogger: {
  webhook: process.env.TEAMS_WEBHOOK, // kept server-only in proxy mode
  mode: 'proxy',
}
```

## Usage

Client (components, composables):

```vue
<script setup lang="ts">
const log = useTeamsLogger();
log.info('Checkout started', { cartId: 'c-1024' });
</script>
```

Server (Nitro routes / middleware) — a per-request child logger carrying `{ requestId, method, url }`
is on the H3 event context:

```ts
export default defineEventHandler((event) => {
  event.context.teamsLogger.info('Processing order', { orderId: 'A-1024' });
});
```

## Options

`teamsLogger` accepts the serializable [`@teams-logger/core` options](https://www.npmjs.com/package/@teams-logger/core)
(`level`, `appName`, `environment`, `redact`, `batch`, `dedupe`, `retry`, `sampleRate`,
`maxQueueSize`, …) plus:

| Option                       | Type                  | Default               | Description                                                           |
| ---------------------------- | --------------------- | --------------------- | --------------------------------------------------------------------- |
| `webhook`                    | `string`              | —                     | Teams workflow webhook URL.                                           |
| `mode`                       | `'public' \| 'proxy'` | `'public'`            | See above.                                                            |
| `proxyRoute`                 | `string`              | `/api/__teams_logger` | Route registered for the client transport in proxy mode.              |
| `captureClientErrors`        | `boolean`             | `true`                | Component (`vue:error`) and browser `window` errors.                  |
| `captureServerErrors`        | `boolean`             | `true`                | Nitro request, API route and SSR render errors.                       |
| `captureUnhandledRejections` | `boolean`             | `true`                | Node `unhandledRejection` (log only); skipped on edge runtimes.       |
| `captureUncaughtExceptions`  | `boolean`             | `false`               | Node `uncaughtException`; logs then lets the process crash.           |
| `requestContext`             | `boolean`             | `true`                | Attach `{ requestId, method, url }` to the per-request server logger. |

## License

[MIT](./LICENSE)
