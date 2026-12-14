/**
 * Runtime configuration. Every value is read from the environment, validated,
 * and parsed into its real type at startup so the rest of the app never has to
 * deal with strings or `undefined`. Invalid configuration fails fast with a
 * message that names the variable but never echoes a secret.
 */
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface MarketConfig {
  readonly baseUrl: string;
  readonly apiKey: string | undefined;
  readonly timeoutMs: number;
  readonly cacheTtlMs: number;
  readonly staleTtlMs: number;
  readonly maxRetries: number;
}

export interface Config {
  readonly env: string;
  readonly port: number;
  readonly host: string;
  readonly logLevel: LogLevel;
  readonly market: MarketConfig;
  readonly publicDir: string;
  readonly dataFile: string;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export class ConfigError extends Error {
  override name = 'ConfigError';
}

function readInt(
  env: NodeJS.ProcessEnv,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ConfigError(`${key} must be an integer between ${min} and ${max}, got ${JSON.stringify(raw)}`);
  }
  return value;
}

function readUrl(env: NodeJS.ProcessEnv, key: string, fallback: string): string {
  const raw = env[key]?.trim() || fallback;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ConfigError(`${key} must be an absolute http(s) URL, got ${JSON.stringify(raw)}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ConfigError(`${key} must use http or https, got ${parsed.protocol}`);
  }
  return parsed.toString().replace(/\/$/, '');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const logLevelRaw = (env['LOG_LEVEL'] ?? 'info').trim().toLowerCase();
  if (!LOG_LEVELS.includes(logLevelRaw as LogLevel)) {
    throw new ConfigError(
      `LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got ${JSON.stringify(logLevelRaw)}`,
    );
  }

  const apiKey = env['MARKET_API_KEY']?.trim();

  return {
    env: (env['NODE_ENV'] ?? 'development').trim() || 'development',
    // Port 0 is allowed: it asks the OS for a free port, which is what the
    // integration tests use. In production a real port is always supplied.
    port: readInt(env, 'PORT', 5173, 0, 65_535),
    host: env['HOST']?.trim() || '127.0.0.1',
    logLevel: logLevelRaw as LogLevel,
    market: {
      baseUrl: readUrl(env, 'MARKET_API_BASE', 'https://api.coingecko.com/api/v3'),
      apiKey: apiKey === undefined || apiKey === '' ? undefined : apiKey,
      timeoutMs: readInt(env, 'MARKET_TIMEOUT_MS', 8_000, 500, 60_000),
      cacheTtlMs: readInt(env, 'MARKET_CACHE_TTL_MS', 60_000, 1_000, 3_600_000),
      staleTtlMs: readInt(env, 'MARKET_STALE_TTL_MS', 86_400_000, 1_000, 604_800_000),
      maxRetries: readInt(env, 'MARKET_MAX_RETRIES', 2, 0, 5),
    },
    publicDir: resolve(ROOT, 'public'),
    dataFile: resolve(ROOT, 'src', 'data', 'btc-history.json'),
  };
}
