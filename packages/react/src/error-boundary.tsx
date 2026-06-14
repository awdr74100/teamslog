import type { Logger, LogFields } from '@teams-logger/core';
import { Component, type ContextType, type ErrorInfo, type ReactNode } from 'react';

import { TeamsLoggerContext } from './context.js';

export interface TeamsLoggerErrorBoundaryProps {
  children?: ReactNode;
  /** Logger to report to; defaults to the one from the nearest {@link TeamsLoggerProvider}. */
  logger?: Logger;
  /**
   * Rendered after an error is caught. A function receives the error and a `reset` callback that
   * clears the error and re-renders `children`. Defaults to nothing.
   */
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  /** Extra fields attached to the reported log record. */
  fields?: LogFields;
  /** Called after the error is reported, for app-specific handling. */
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface State {
  error: Error | null;
}

/**
 * Catches render errors in its subtree, reports them to the teams-logger logger (with the React
 * component stack) and renders a fallback. The logger is taken from {@link TeamsLoggerProvider} via
 * context, or from the `logger` prop when used standalone.
 */
export class TeamsLoggerErrorBoundary extends Component<TeamsLoggerErrorBoundaryProps, State> {
  static override contextType = TeamsLoggerContext;
  declare context: ContextType<typeof TeamsLoggerContext>;

  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    const logger = this.props.logger ?? this.context;
    const fields: LogFields = { source: 'react-error-boundary', ...this.props.fields };
    if (info.componentStack) fields['componentStack'] = info.componentStack;
    logger?.error(error, fields);
    this.props.onError?.(error, info);
  }

  private readonly reset = (): void => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;

    const { fallback } = this.props;
    return typeof fallback === 'function' ? fallback(error, this.reset) : (fallback ?? null);
  }
}
