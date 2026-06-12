# @teams-logger/vue

> Vue 3 adapter for [teams-logger](https://github.com/awdr74100/teams-logger): a plugin and composable that report Vue errors and custom logs to a Microsoft Teams workflow webhook as Adaptive Cards.

This package wraps [`@teams-logger/core`](https://www.npmjs.com/package/@teams-logger/core). Install it as a Vue plugin and component errors are captured automatically; use the `useTeamsLogger()` composable for custom logging anywhere in your app.

- **Automatic error capture** — hooks `app.config.errorHandler` (with component name and lifecycle hook) and, in the browser, uncaught `window` errors and unhandled promise rejections.
- **Composable + global** — `useTeamsLogger()` in `setup`, or `this.$log` in the Options API and templates.
- **All of core's reliability** — batching, retries, dedupe, redaction and per-request timeout.

## Install

```bash
pnpm add @teams-logger/vue
```

`vue` (>= 3) is a peer dependency; `@teams-logger/core` is bundled as a dependency.

## Quick start

```ts
import { createApp } from 'vue';
import { createTeamsLogger } from '@teams-logger/vue';
import App from './App.vue';

const log = createTeamsLogger({
  webhook: 'https://prod-00.westus.logic.azure.com/workflows/...', // Teams workflow webhook URL
  appName: 'storefront',
  level: 'info',
});

const app = createApp(App);
app.use(log);
app.mount('#app');

// `log` is also a logger you can call directly, e.g. in main.ts or a store.
log.info('app booted');
```

From then on, any error thrown in a component is reported automatically.

## Logging from components

```vue
<script setup lang="ts">
import { useTeamsLogger } from '@teams-logger/vue';

const log = useTeamsLogger();

function checkout() {
  log.info('Checkout started', { cartId: 'c-1024' });
}
</script>
```

Options API and templates can use `this.$log` (enabled by default):

```ts
export default {
  mounted() {
    this.$log.debug('Dashboard mounted');
  },
};
```

## Options

`createTeamsLogger` accepts every [`@teams-logger/core` option](https://www.npmjs.com/package/@teams-logger/core) (`webhook`, `level`, `appName`, `redact`, `batch`, `retry`, …) plus:

| Option                | Type              | Default  | Description                                                                            |
| --------------------- | ----------------- | -------- | -------------------------------------------------------------------------------------- |
| `captureGlobalErrors` | `boolean`         | `true`   | Also capture uncaught `window` errors and unhandled promise rejections (browser only). |
| `globalProperty`      | `string \| false` | `'$log'` | Name to expose the logger on `app.config.globalProperties`; `false` to skip.           |

The plugin chains any `errorHandler` you set before `app.use()`, so it composes with other error reporters.

## Card appearance

Pick a built-in card template (re-exported from core, no second import needed) or pass your own `CardRenderer`:

```ts
import { createTeamsLogger, compactCard } from '@teams-logger/vue';

const log = createTeamsLogger({ webhook, renderCard: compactCard });
```

`defaultCard`, `compactCard` and `detailedCard` are available; see [`@teams-logger/core`](https://www.npmjs.com/package/@teams-logger/core#card-appearance) for the full rundown.

## License

[MIT](./LICENSE)
