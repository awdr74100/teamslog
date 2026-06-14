import { TeamsLoggerErrorBoundary, useTeamsLogger } from '@teams-logger/react';
import type { LogLevel } from '@teams-logger/react';
import { useEffect, useState } from 'react';

import { Bomb } from './components/Bomb.js';
import { loadConfig, saveConfig, type PlaygroundConfig, type Template } from './config.js';

const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
const templates: Template[] = ['default', 'compact', 'detailed'];

interface Entry {
  kind: 'sent' | 'error' | 'local';
  text: string;
  at: string;
}

const tagClass: Record<Entry['kind'], string> = {
  sent: 'bg-emerald-100 text-emerald-800',
  error: 'bg-red-100 text-red-800',
  local: 'bg-gray-200 text-gray-700',
};

export function App() {
  const log = useTeamsLogger();
  const [config, setConfig] = useState<PlaygroundConfig>(() => loadConfig());
  const [events, setEvents] = useState<Entry[]>([]);
  const [fieldsText, setFieldsText] = useState(
    '{\n  "userId": "u-1024",\n  "password": "should-be-redacted"\n}',
  );
  const [bombId, setBombId] = useState(0);

  const hasWebhook = config.webhook.trim().length > 0;

  function push(kind: Entry['kind'], text: string): void {
    setEvents((prev) => [{ kind, text, at: new Date().toLocaleTimeString() }, ...prev]);
  }

  // onSend / onError (wired in main.tsx) broadcast delivery results as a window event.
  useEffect(() => {
    const onEvent = (event: Event): void => {
      const detail = (event as CustomEvent<{ kind: 'sent' | 'error'; text: string }>).detail;
      setEvents((prev) => [
        { kind: detail.kind, text: detail.text, at: new Date().toLocaleTimeString() },
        ...prev,
      ]);
    };
    window.addEventListener('teams-logger:event', onEvent);
    return () => window.removeEventListener('teams-logger:event', onEvent);
  }, []);

  function updateConfig<K extends keyof PlaygroundConfig>(
    key: K,
    value: PlaygroundConfig[K],
  ): void {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  // --- Manual logging -------------------------------------------------------
  function parsedFields(): Record<string, unknown> | undefined {
    try {
      const value = JSON.parse(fieldsText) as unknown;
      return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
    } catch {
      push('error', 'Fields textarea is not valid JSON — sending without fields.');
      return undefined;
    }
  }

  function send(level: LogLevel): void {
    const fields = parsedFields();
    if (level === 'error') {
      log.error(new Error('Manual error from the playground'), fields);
    } else {
      log[level](`Manual ${level} message`, fields);
    }
    push('local', `log.${level}() called`);
  }

  async function flush(): Promise<void> {
    await log.flush();
    push('local', 'log.flush() resolved');
  }

  // --- Automatic capture ----------------------------------------------------
  function detonate(): void {
    // Bumping the key remounts a fresh boundary + bomb, so it can be triggered repeatedly.
    setBombId((id) => id + 1);
    push('local', 'Mounted a throwing component — the error boundary should report it');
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

  // --- Config ---------------------------------------------------------------
  function apply(): void {
    saveConfig(config);
    location.reload();
  }

  return (
    <main className="mx-auto max-w-3xl px-5 pb-16 pt-8 font-sans text-gray-900">
      <h1 className="mb-1 text-2xl font-bold">teams-logger · React playground</h1>
      <p className="mt-0 text-gray-600">
        A live demo of <code>@teams-logger/react</code>: the error boundary captures render and
        window errors automatically, and <code>useTeamsLogger()</code> sends custom logs to your
        Teams channel.
      </p>

      {!hasWebhook && (
        <p className="rounded-lg border border-amber-300 bg-amber-100 px-4 py-3">
          ⚠️ No webhook set — logging is disabled. Paste your Teams workflow webhook below and press{' '}
          <strong>Apply &amp; reload</strong>.
        </p>
      )}

      <section className="card">
        <h2>Configuration</h2>
        <label className="field">
          Webhook URL
          <input
            className="control"
            type="url"
            placeholder="https://…logic.azure.com/workflows/…"
            value={config.webhook}
            onChange={(e) => updateConfig('webhook', e.target.value)}
          />
        </label>
        <div className="flex gap-4">
          <label className="field flex-1">
            App name
            <input
              className="control"
              type="text"
              value={config.appName}
              onChange={(e) => updateConfig('appName', e.target.value)}
            />
          </label>
          <label className="field flex-1">
            Environment
            <input
              className="control"
              type="text"
              value={config.environment}
              onChange={(e) => updateConfig('environment', e.target.value)}
            />
          </label>
        </div>
        <div className="flex gap-4">
          <label className="field flex-1">
            Min level
            <select
              className="control"
              value={config.level}
              onChange={(e) => updateConfig('level', e.target.value as LogLevel)}
            >
              {levels.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>
          <label className="field flex-1">
            Card template
            <select
              className="control"
              value={config.template}
              onChange={(e) => updateConfig('template', e.target.value as Template)}
            >
              {templates.map((template) => (
                <option key={template} value={template}>
                  {template}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="btn btn-primary" onClick={apply}>
          Apply &amp; reload
        </button>
      </section>

      <section className="card">
        <h2>Custom logs</h2>
        <label className="field">
          Fields (JSON)
          <textarea
            className="control resize-y font-mono"
            rows={4}
            spellCheck={false}
            value={fieldsText}
            onChange={(e) => setFieldsText(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {levels.map((level) => (
            <button key={level} className="btn" onClick={() => send(level)}>
              log.{level}()
            </button>
          ))}
          <button className="btn" onClick={flush}>
            flush()
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Automatic error capture</h2>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={detonate}>
            Throw in a component
          </button>
          <button className="btn" onClick={throwWindowError}>
            Throw an uncaught window error
          </button>
          <button className="btn" onClick={throwRejection}>
            Reject a promise
          </button>
        </div>
        {bombId > 0 && (
          <p className="mt-3 text-sm text-gray-600">
            <TeamsLoggerErrorBoundary
              key={bombId}
              fallback={
                <span className="text-sm text-gray-500">
                  💥 component crashed — reported to Teams
                </span>
              }
            >
              <Bomb explode />
            </TeamsLoggerErrorBoundary>
          </p>
        )}
      </section>

      <section className="card">
        <h2>Activity</h2>
        {events.length === 0 ? (
          <p className="text-sm text-gray-600">Nothing yet — try the buttons above.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {events.map((entry, index) => (
              <li
                key={index}
                className="flex items-baseline gap-2.5 rounded-lg bg-gray-50 px-2.5 py-1.5 text-sm"
              >
                <span className="tabular-nums text-gray-400">{entry.at}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.7rem] font-bold uppercase ${tagClass[entry.kind]}`}
                >
                  {entry.kind}
                </span>
                <span>{entry.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
