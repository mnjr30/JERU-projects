/**
 * Minimal structured logger.
 *
 * One JSON object per line in production so a log collector can parse it; a
 * readable line in development. Secrets are never passed in: the market client
 * logs the error string from fetch, not the request headers.
 */

import type { LogLevel } from '../config.ts';

const ORDER: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export function createLogger(level: LogLevel, env: string): Logger {
  const threshold = ORDER.indexOf(level);
  const structured = env === 'production';

  const emit = (severity: LogLevel, message: string, meta?: Record<string, unknown>): void => {
    if (ORDER.indexOf(severity) < threshold) return;
    const payload = {
      ts: new Date().toISOString(),
      level: severity,
      msg: message,
      ...(meta ?? {}),
    };
    const line = structured
      ? JSON.stringify(payload)
      : `${payload.ts} ${severity.toUpperCase().padEnd(5)} ${message}${meta ? ` ${JSON.stringify(meta)}` : ''}`;
    if (severity === 'error') process.stderr.write(`${line}\n`);
    else process.stdout.write(`${line}\n`);
  };

  return {
    debug: (m, meta) => emit('debug', m, meta),
    info: (m, meta) => emit('info', m, meta),
    warn: (m, meta) => emit('warn', m, meta),
    error: (m, meta) => emit('error', m, meta),
  };
}
