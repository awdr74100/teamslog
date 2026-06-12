import type { Logger, LoggerOptions } from '@teams-logger/core';
import type { App } from 'vue';

export interface TeamsLoggerOptions extends LoggerOptions {
  /**
   * Also capture uncaught errors (`window.onerror`) and unhandled promise rejections on the global
   * object. Has no effect outside a browser. Defaults to true.
   */
  captureGlobalErrors?: boolean;
  /**
   * Expose the logger on `app.config.globalProperties` under this name, so the Options API and
   * templates can use `this.$log`. Pass false to skip. Defaults to '$log'.
   */
  globalProperty?: string | false;
}

/** A teams-logger logger that is also installable as a Vue plugin via `app.use()`. */
export interface TeamsLogger extends Logger {
  install(app: App): void;
}

declare module 'vue' {
  interface ComponentCustomProperties {
    /**
     * The teams-logger logger, available when the plugin is installed with the default
     * `globalProperty`.
     */
    $log: Logger;
  }
}
