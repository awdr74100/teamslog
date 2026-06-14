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
    <main className="page">
      <h1>teams-logger · React playground</h1>
      <p className="lede">
        A live demo of <code>@teams-logger/react</code>: the error boundary captures render and
        window errors automatically, and <code>useTeamsLogger()</code> sends custom logs to your
        Teams channel.
      </p>

      {!hasWebhook && (
        <p className="banner">
          ⚠️ No webhook set — logging is disabled. Paste your Teams workflow webhook below and press{' '}
          <strong>Apply &amp; reload</strong>.
        </p>
      )}

      <section className="card">
        <h2>Configuration</h2>
        <label>
          Webhook URL
          <input
            type="url"
            placeholder="https://…logic.azure.com/workflows/…"
            value={config.webhook}
            onChange={(e) => updateConfig('webhook', e.target.value)}
          />
        </label>
        <div className="row">
          <label>
            App name
            <input
              type="text"
              value={config.appName}
              onChange={(e) => updateConfig('appName', e.target.value)}
            />
          </label>
          <label>
            Environment
            <input
              type="text"
              value={config.environment}
              onChange={(e) => updateConfig('environment', e.target.value)}
            />
          </label>
        </div>
        <div className="row">
          <label>
            Min level
            <select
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
          <label>
            Card template
            <select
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
        <button className="primary" onClick={apply}>
          Apply &amp; reload
        </button>
      </section>

      <section className="card">
        <h2>Custom logs</h2>
        <label>
          Fields (JSON)
          <textarea
            rows={4}
            spellCheck={false}
            value={fieldsText}
            onChange={(e) => setFieldsText(e.target.value)}
          />
        </label>
        <div className="buttons">
          {levels.map((level) => (
            <button key={level} onClick={() => send(level)}>
              log.{level}()
            </button>
          ))}
          <button onClick={flush}>flush()</button>
        </div>
      </section>

      <section className="card">
        <h2>Automatic error capture</h2>
        <div className="buttons">
          <button onClick={detonate}>Throw in a component</button>
          <button onClick={throwWindowError}>Throw an uncaught window error</button>
          <button onClick={throwRejection}>Reject a promise</button>
        </div>
        {bombId > 0 && (
          <p className="hint">
            <TeamsLoggerErrorBoundary
              key={bombId}
              fallback={<span className="bomb">💥 component crashed — reported to Teams</span>}
            >
              <Bomb explode />
            </TeamsLoggerErrorBoundary>
          </p>
        )}
      </section>

      <section className="card">
        <h2>Activity</h2>
        {events.length === 0 ? (
          <p className="hint">Nothing yet — try the buttons above.</p>
        ) : (
          <ul className="events">
            {events.map((entry, index) => (
              <li key={index} className={entry.kind}>
                <span className="time">{entry.at}</span>
                <span className="tag">{entry.kind}</span>
                <span>{entry.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
