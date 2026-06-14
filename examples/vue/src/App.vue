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

const tagClass: Record<Entry['kind'], string> = {
  sent: 'bg-emerald-100 text-emerald-800',
  error: 'bg-red-100 text-red-800',
  local: 'bg-gray-200 text-gray-700',
};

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
  <main class="mx-auto max-w-3xl px-5 pb-16 pt-8 font-sans text-gray-900">
    <h1 class="mb-1 text-2xl font-bold">teams-logger · Vue playground</h1>
    <p class="mt-0 text-gray-600">
      A live demo of <code>@teams-logger/vue</code>: the plugin captures Vue and window errors
      automatically, and <code>useTeamsLogger()</code> sends custom logs to your Teams channel.
    </p>

    <p v-if="!hasWebhook" class="rounded-lg border border-amber-300 bg-amber-100 px-4 py-3">
      ⚠️ No webhook set — logging is disabled. Paste your Teams workflow webhook below and press
      <strong>Apply &amp; reload</strong>.
    </p>

    <section class="card">
      <h2>Configuration</h2>
      <label class="field">
        Webhook URL
        <input
          v-model="config.webhook"
          class="control"
          type="url"
          placeholder="https://…logic.azure.com/workflows/…"
        />
      </label>
      <div class="flex gap-4">
        <label class="field flex-1">
          App name
          <input v-model="config.appName" class="control" type="text" />
        </label>
        <label class="field flex-1">
          Environment
          <input v-model="config.environment" class="control" type="text" />
        </label>
      </div>
      <div class="flex gap-4">
        <label class="field flex-1">
          Min level
          <select v-model="config.level" class="control">
            <option v-for="level in levels" :key="level" :value="level">{{ level }}</option>
          </select>
        </label>
        <label class="field flex-1">
          Card template
          <select v-model="config.template" class="control">
            <option value="default">default</option>
            <option value="compact">compact</option>
            <option value="detailed">detailed</option>
          </select>
        </label>
      </div>
      <button class="btn btn-primary" @click="apply">Apply &amp; reload</button>
    </section>

    <section class="card">
      <h2>Custom logs</h2>
      <label class="field">
        Fields (JSON)
        <textarea v-model="fieldsText" class="control resize-y font-mono" rows="4" spellcheck="false" />
      </label>
      <div class="flex flex-wrap gap-2">
        <button v-for="level in levels" :key="level" class="btn" @click="send(level)">
          log.{{ level }}()
        </button>
        <button class="btn" @click="flush">flush()</button>
      </div>
    </section>

    <section class="card">
      <h2>Automatic error capture</h2>
      <div class="flex flex-wrap gap-2">
        <button class="btn" @click="detonate">Throw in a component</button>
        <button class="btn" @click="throwWindowError">Throw an uncaught window error</button>
        <button class="btn" @click="throwRejection">Reject a promise</button>
      </div>
      <p class="mt-3 text-sm text-gray-600"><Bomb v-if="showBomb" :explode="true" /></p>
    </section>

    <section class="card">
      <h2>Activity</h2>
      <p v-if="events.length === 0" class="text-sm text-gray-600">
        Nothing yet — try the buttons above.
      </p>
      <ul v-else class="m-0 flex list-none flex-col gap-1.5 p-0">
        <li
          v-for="(entry, index) in events"
          :key="index"
          class="flex items-baseline gap-2.5 rounded-lg bg-gray-50 px-2.5 py-1.5 text-sm"
        >
          <span class="tabular-nums text-gray-400">{{ entry.at }}</span>
          <span
            class="rounded-full px-1.5 py-0.5 text-[0.7rem] font-bold uppercase"
            :class="tagClass[entry.kind]"
          >
            {{ entry.kind }}
          </span>
          <span>{{ entry.text }}</span>
        </li>
      </ul>
    </section>
  </main>
</template>
