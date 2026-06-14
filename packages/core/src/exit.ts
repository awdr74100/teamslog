/**
 * Flushes registered dispatchers when the runtime is about to exit. A single shared listener serves
 * every logger so creating many loggers never piles up exit handlers.
 */

/** Minimal surface the registry needs; the Dispatcher satisfies it structurally. */
export interface ExitFlushable {
  flush(): Promise<void>;
  flushExit(): void;
}

const registered = new Set<ExitFlushable>();
let installed = false;

/** Flush every registered target; `keepalive` lets browser sends survive a page unload. */
export function flushRegistered(keepalive: boolean): void {
  for (const target of registered) {
    if (keepalive) target.flushExit();
    else void target.flush();
  }
}

function install(): void {
  if (installed) return;
  installed = true;

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    // pagehide fires on tab close, navigation and bfcache; keepalive sends survive unload.
    window.addEventListener('pagehide', () => flushRegistered(true));
  } else if (typeof process !== 'undefined' && typeof process.on === 'function') {
    // Best-effort on graceful exit, when the event loop empties.
    process.on('beforeExit', () => flushRegistered(false));
  }
}

/** Register a target to be flushed when the runtime exits. */
export function registerExitFlush(target: ExitFlushable): void {
  install();
  registered.add(target);
}
