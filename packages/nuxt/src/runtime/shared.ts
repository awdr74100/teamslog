import type { LoggerOptions } from '@teams-logger/core';

/**
 * The subset of {@link LoggerOptions} that survives `runtimeConfig` serialization — everything
 * except the webhook (resolved separately) and the function options (`fetch`, callbacks,
 * `renderCard`, `transform`).
 */
export type SerializableLoggerOptions = Partial<
  Omit<
    LoggerOptions,
    'webhook' | 'fetch' | 'onError' | 'onSend' | 'onDrop' | 'renderCard' | 'transform'
  >
>;

/**
 * Combine the runtime-config options with a resolved delivery target (the webhook in public mode,
 * or the proxy route on the client in proxy mode). A missing target disables the logger so it is a
 * no-op instead of throwing on construction.
 */
export function buildLoggerOptions(
  target: string,
  options: SerializableLoggerOptions,
): LoggerOptions {
  return {
    ...options,
    webhook: target,
    enabled: (options.enabled ?? true) && target.length > 0,
  };
}
