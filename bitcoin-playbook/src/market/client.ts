/**
 * Live spot price client.
 *
 * Design constraints:
 *   - The site must render fully when the upstream API is down, rate limited or
 *     slow. Nothing on a request path may throw because of a third party.
 *   - Outbound calls carry a hard timeout, bounded retries with exponential
 *     backoff and jitter, and never retry a 4xx (that is not transient).
 *   - Responses are cached with a TTL, and a stale-but-usable cached value is
 *     served with an explicit `stale: true` flag so the UI can say so.
 *   - If upstream has never succeeded, the bundled end-of-series price is used
 *     and the response is marked `source: 'bundled'`.
 */

import type { MarketConfig } from '../config.ts';
import type { Series } from '../domain/metrics.ts';

export type PriceSource = 'live' | 'cache' | 'stale-cache' | 'bundled';

export interface SpotPrice {
  readonly priceInr: number;
  readonly change24hPct: number | null;
  readonly marketCapInr: number | null;
  readonly observedAt: string;
  readonly source: PriceSource;
  /** True when the figure did not come from a successful call this request. */
  readonly stale: boolean;
}

export interface MarketClient {
  getSpot(): Promise<SpotPrice>;
  /** Diagnostics for /readyz and the ops panel. */
  status(): {
    readonly lastSuccessAt: string | null;
    readonly lastError: string | null;
    readonly consecutiveFailures: number;
  };
}

interface CacheEntry {
  readonly value: SpotPrice;
  readonly storedAtMs: number;
}

export interface MarketClientDeps {
  readonly config: MarketConfig;
  /** Bundled fallback: the last close from the shipped history file. */
  readonly fallback: { readonly priceInr: number; readonly date: string };
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly log?: (level: 'warn' | 'info', message: string, meta?: Record<string, unknown>) => void;
}

interface CoinGeckoSimplePrice {
  bitcoin?: {
    inr?: number;
    inr_24h_change?: number;
    inr_market_cap?: number;
    last_updated_at?: number;
  };
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createMarketClient(deps: MarketClientDeps): MarketClient {
  const { config, fallback } = deps;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const log = deps.log ?? (() => {});

  let cache: CacheEntry | null = null;
  let inFlight: Promise<SpotPrice> | null = null;
  let lastSuccessAt: string | null = null;
  let lastError: string | null = null;
  let consecutiveFailures = 0;

  const bundled = (): SpotPrice => ({
    priceInr: fallback.priceInr,
    change24hPct: null,
    marketCapInr: null,
    observedAt: `${fallback.date}T00:00:00.000Z`,
    source: 'bundled',
    stale: true,
  });

  async function fetchOnce(): Promise<SpotPrice> {
    const url = new URL(`${config.baseUrl}/simple/price`);
    url.searchParams.set('ids', 'bitcoin');
    url.searchParams.set('vs_currencies', 'inr');
    url.searchParams.set('include_24hr_change', 'true');
    url.searchParams.set('include_market_cap', 'true');
    url.searchParams.set('include_last_updated_at', 'true');

    const headers: Record<string, string> = { accept: 'application/json' };
    if (config.apiKey !== undefined) headers['x-cg-demo-api-key'] = config.apiKey;

    const response = await fetchImpl(url, {
      headers,
      signal: AbortSignal.timeout(config.timeoutMs),
    });

    if (!response.ok) {
      // 4xx will not fix itself; only 5xx and 429 are worth retrying.
      const retryable = response.status >= 500 || response.status === 429;
      throw Object.assign(new Error(`upstream ${response.status} ${response.statusText}`), {
        retryable,
        status: response.status,
      });
    }

    const body = (await response.json()) as CoinGeckoSimplePrice;
    const price = body.bitcoin?.inr;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      throw Object.assign(new Error('upstream payload missing a usable bitcoin.inr price'), {
        retryable: false,
      });
    }

    const updatedAt = body.bitcoin?.last_updated_at;
    return {
      priceInr: price,
      change24hPct: typeof body.bitcoin?.inr_24h_change === 'number' ? body.bitcoin.inr_24h_change : null,
      marketCapInr: typeof body.bitcoin?.inr_market_cap === 'number' ? body.bitcoin.inr_market_cap : null,
      observedAt: new Date(typeof updatedAt === 'number' ? updatedAt * 1000 : now()).toISOString(),
      source: 'live',
      stale: false,
    };
  }

  async function refresh(): Promise<SpotPrice> {
    let lastThrown: unknown;
    for (let attempt = 0; attempt <= config.maxRetries; attempt += 1) {
      try {
        const value = await fetchOnce();
        cache = { value, storedAtMs: now() };
        lastSuccessAt = new Date().toISOString();
        lastError = null;
        consecutiveFailures = 0;
        return value;
      } catch (error) {
        lastThrown = error;
        const retryable = (error as { retryable?: boolean }).retryable === true;
        if (!retryable || attempt === config.maxRetries) break;
        const backoff = 250 * 2 ** attempt + Math.floor(Math.random() * 100);
        log('warn', 'market fetch failed, retrying', {
          attempt: attempt + 1,
          backoffMs: backoff,
          error: String(error),
        });
        await sleep(backoff);
      }
    }

    consecutiveFailures += 1;
    lastError = String(lastThrown);
    log('warn', 'market fetch exhausted retries', { error: lastError });

    const age = cache ? now() - cache.storedAtMs : Number.POSITIVE_INFINITY;
    if (cache && age <= config.staleTtlMs) {
      return { ...cache.value, source: 'stale-cache', stale: true };
    }
    return bundled();
  }

  return {
    async getSpot(): Promise<SpotPrice> {
      const age = cache ? now() - cache.storedAtMs : Number.POSITIVE_INFINITY;
      if (cache && age < config.cacheTtlMs) {
        return { ...cache.value, source: 'cache', stale: false };
      }
      // Collapse concurrent refreshes so a burst of requests makes one call.
      inFlight ??= refresh().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
    status: () => ({ lastSuccessAt, lastError, consecutiveFailures }),
  };
}

/** Build the bundled fallback from the shipped history file. */
export function fallbackFromSeries(series: Series): { priceInr: number; date: string } {
  const lastBar = series[series.length - 1];
  if (!lastBar) throw new Error('bundled history is empty; run `npm run refresh-data`');
  return { priceInr: lastBar[1], date: lastBar[0] };
}
