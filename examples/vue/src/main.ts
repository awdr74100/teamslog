import { compactCard, createTeamsLogger, defaultCard, detailedCard } from '@teams-logger/vue';
import type { CardRenderer } from '@teams-logger/vue';
import { createApp } from 'vue';

import App from './App.vue';
import { loadConfig } from './config.js';

const config = loadConfig();

const templates: Record<string, CardRenderer> = {
  default: defaultCard,
  compact: compactCard,
  detailed: detailedCard,
};

const hasWebhook = config.webhook.trim().length > 0;

const log = createTeamsLogger({
  // createTeamsLogger requires a non-empty webhook, so use a placeholder + enabled:false until set.
  webhook: hasWebhook ? config.webhook : 'https://example.invalid/not-configured',
  enabled: hasWebhook,
  appName: config.appName,
  environment: config.environment,
  level: config.level,
  renderCard: templates[config.template],
  // Playground: deliver each record immediately and skip dedupe so every click shows up in Teams.
  batch: false,
  dedupe: false,
  onSend: (records) =>
    window.dispatchEvent(
      new CustomEvent('teams-logger:event', {
        detail: { kind: 'sent', text: `Delivered ${records.length} record(s) to Teams` },
      }),
    ),
  onError: (error) =>
    window.dispatchEvent(
      new CustomEvent('teams-logger:event', {
        detail: { kind: 'error', text: `Delivery failed: ${String(error)}` },
      }),
    ),
});

createApp(App).use(log).mount('#app');
