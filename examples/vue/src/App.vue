<script setup lang="ts">
import { useTeamsLogger } from '@teams-logger/vue';
import type { LogLevel } from '@teams-logger/vue';
import { onMounted, ref } from 'vue';

import Bomb from './components/Bomb.vue';
import { loadConfig, saveConfig, type PlaygroundConfig } from './config.js';

const log = useTeamsLogger();
const config = ref<PlaygroundConfig>(loadConfig());
const hasWebhook = config.value.webhook.trim().length > 0;

interface Entry {
  kind: 'sent' | 'error' | 'local';
  text: string;
  at: string;
}
const events = ref<Entry[]>([]);

function push(kind: Entry['kind'], text: string): void {
  events.value.unshift({ kind, text, at: new Date().toLocaleTimeString() });
}

onMounted(() => {
  window.addEventListener('teams-logger:event', (event) => {
    const detail = (event as CustomEvent<{ kind: 'sent' | 'error'; text: string }>).detail;
    push(detail.kind, detail.text);
  });
});

// --- Manual logging ---------------------------------------------------------
const fieldsText = ref('{\n  "userId": "u-1024",\n  "password": "should-be-redacted"\n}');

function parsedFields(): Record<string, unknown> | undefined {
  try {
    const value = JSON.parse(fieldsText.value) as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
  } catch {
    push('error', 'Fields textarea is not valid JSON — sending without fields.');
    return undefined;
  }
}

const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];

function send(level: LogLevel): void {
  const fields = parsedFields();
  if (level === 'error') {
    log.error(new Error('Manual error from the playground'), fields);
  } else {
    log[level](`Manual ${level} message`, fields);
  }
  push('local', `log.${level}() called`);
}

// --- Automatic capture ------------------------------------------------------
const showBomb = ref(false);

function detonate(): void {
  showBomb.value = false;
  // Force a fresh mount so the component's setup runs (and throws) again.
  requestAnimationFrame(() => {
    showBomb.value = true;
  });
  push('local', 'Mounted a throwing component — Vue errorHandler should report it');
}

function throwWindowError(): void {
  setTimeout(() => {
    throw new Error('Uncaught window error from the playground');
  });
  push('local', 'Scheduled an uncaught window error');
}

function throwRejection(): void {
  void Promise.reject(new Error('Unhandled promise rejection from the playground'));
  push('local', 'Triggered an unhandled promise rejection');
}

async function flush(): Promise<void> {
  await log.flush();
  push('local', 'log.flush() resolved');
}

// --- Config -----------------------------------------------------------------
function apply(): void {
  saveConfig(config.value);
  location.reload();
}
</script>

<template>
  <main class="page">
    <h1>teams-logger · Vue playground</h1>
    <p class="lede">
      A live demo of <code>@teams-logger/vue</code>: the plugin captures Vue and window errors
      automatically, and <code>useTeamsLogger()</code> sends custom logs to your Teams channel.
    </p>

    <p v-if="!hasWebhook" class="banner">
      ⚠️ No webhook set — logging is disabled. Paste your Teams workflow webhook below and press
      <strong>Apply &amp; reload</strong>.
    </p>

    <section class="card">
      <h2>Configuration</h2>
      <label>
        Webhook URL
        <input v-model="config.webhook" type="url" placeholder="https://…logic.azure.com/workflows/…" />
      </label>
      <div class="row">
        <label>
          App name
          <input v-model="config.appName" type="text" />
        </label>
        <label>
          Environment
          <input v-model="config.environment" type="text" />
        </label>
      </div>
      <div class="row">
        <label>
          Min level
          <select v-model="config.level">
            <option v-for="level in levels" :key="level" :value="level">{{ level }}</option>
          </select>
        </label>
        <label>
          Card template
          <select v-model="config.template">
            <option value="default">default</option>
            <option value="compact">compact</option>
            <option value="detailed">detailed</option>
          </select>
        </label>
      </div>
      <button class="primary" @click="apply">Apply &amp; reload</button>
    </section>

    <section class="card">
      <h2>Custom logs</h2>
      <label>
        Fields (JSON)
        <textarea v-model="fieldsText" rows="4" spellcheck="false"></textarea>
      </label>
      <div class="buttons">
        <button v-for="level in levels" :key="level" @click="send(level)">log.{{ level }}()</button>
        <button @click="flush">flush()</button>
      </div>
    </section>

    <section class="card">
      <h2>Automatic error capture</h2>
      <div class="buttons">
        <button @click="detonate">Throw in a component</button>
        <button @click="throwWindowError">Throw an uncaught window error</button>
        <button @click="throwRejection">Reject a promise</button>
      </div>
      <p class="hint"><Bomb v-if="showBomb" :explode="true" /></p>
    </section>

    <section class="card">
      <h2>Activity</h2>
      <p v-if="events.length === 0" class="hint">Nothing yet — try the buttons above.</p>
      <ul class="events">
        <li v-for="(entry, index) in events" :key="index" :class="entry.kind">
          <span class="time">{{ entry.at }}</span>
          <span class="tag">{{ entry.kind }}</span>
          <span>{{ entry.text }}</span>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.page {
  max-width: 720px;
  margin: 0 auto;
  padding: 2rem 1.25rem 4rem;
  font-family: system-ui, sans-serif;
  color: #111827;
}
h1 {
  margin-bottom: 0.25rem;
}
.lede {
  color: #4b5563;
  margin-top: 0;
}
code {
  background: #f3f4f6;
  padding: 0.1em 0.35em;
  border-radius: 4px;
  font-size: 0.9em;
}
.banner {
  background: #fef3c7;
  border: 1px solid #fcd34d;
  border-radius: 8px;
  padding: 0.75rem 1rem;
}
.card {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 1.25rem;
  margin-top: 1.25rem;
}
.card h2 {
  margin-top: 0;
  font-size: 1.05rem;
}
label {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #374151;
  margin-bottom: 0.75rem;
}
.row {
  display: flex;
  gap: 1rem;
}
.row label {
  flex: 1;
}
input,
select,
textarea {
  font: inherit;
  font-weight: 400;
  padding: 0.5rem 0.6rem;
  border: 1px solid #d1d5db;
  border-radius: 8px;
}
textarea {
  font-family: ui-monospace, monospace;
  resize: vertical;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
button {
  font: inherit;
  cursor: pointer;
  padding: 0.5rem 0.85rem;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: #fff;
}
button:hover {
  background: #f9fafb;
}
button.primary {
  background: #4f46e5;
  border-color: #4f46e5;
  color: #fff;
}
.hint {
  color: #6b7280;
  font-size: 0.85rem;
}
.events {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.events li {
  display: flex;
  gap: 0.6rem;
  align-items: baseline;
  font-size: 0.85rem;
  padding: 0.4rem 0.6rem;
  border-radius: 8px;
  background: #f9fafb;
}
.events .time {
  color: #9ca3af;
  font-variant-numeric: tabular-nums;
}
.events .tag {
  text-transform: uppercase;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  background: #e5e7eb;
  color: #374151;
}
.events li.sent .tag {
  background: #d1fae5;
  color: #065f46;
}
.events li.error .tag {
  background: #fee2e2;
  color: #991b1b;
}
</style>
