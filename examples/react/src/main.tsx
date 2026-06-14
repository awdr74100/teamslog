import {
  compactCard,
  createTeamsLogger,
  defaultCard,
  detailedCard,
  TeamsLoggerProvider,
} from '@teams-logger/react';
import type { CardRenderer } from '@teams-logger/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.js';
import { loadConfig } from './config.js';

import './styles.css';

const config = loadConfig();

const templates: Record<string, CardRenderer> = {
  default: defaultCard,
  compact: compactCard,
  detailed: detailedCard,
};

const hasWebhook = config.webhook.trim().length > 0;

const logger = createTeamsLogger({
  // A disabled logger needs no webhook, so leave it empty until configured.
  webhook: config.webhook,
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

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// StrictMode double-invokes effects in dev; the provider's global-error listeners attach and detach
// cleanly, so this also doubles as a teardown smoke test.
createRoot(root).render(
  <StrictMode>
    <TeamsLoggerProvider logger={logger}>
      <App />
    </TeamsLoggerProvider>
  </StrictMode>,
);
