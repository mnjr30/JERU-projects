/**
 * HTTP server: routing, graceful shutdown and lifecycle wiring.
 *
 * Pages are rendered per request from in-memory data, so the only I/O on a
 * request path is the cached spot-price lookup. Nothing here throws to the
 * client: unhandled failures become a 500 with no internal detail, and the
 * process shuts down cleanly on SIGTERM/SIGINT within the platform window.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

import { loadConfig, ConfigError, type Config } from './config.ts';
import { loadHistory, DataError, type MarketHistory } from './data/load.ts';
import { createMarketClient, fallbackFromSeries, type MarketClient } from './market/client.ts';
import { createLogger, type Logger } from './lib/logger.ts';
import { HttpError, applySecurityHeaders, errorPage, sendHtml, sendJson, sendStatic, sendText } from './http/respond.ts';
import { homeView, assetInputs, type ViewContext } from './views/home.ts';
import { planView } from './views/plan.ts';
import { tipsView } from './views/tips.ts';
import { taxView } from './views/tax.ts';
import {
  annualisedVolatilityPct,
  cagrPct,
  maxDrawdown,
  shareOfDaysBelowPeak,
  simulateDca,
  spanYears,
} from './domain/metrics.ts';
import { effectiveVdaRatePct } from './domain/tax.ts';

const SHUTDOWN_GRACE_MS = 10_000;

export interface AppContext {
  readonly config: Config;
  readonly history: MarketHistory;
  readonly market: MarketClient;
  readonly logger: Logger;
  readonly metrics: unknown;
  readonly startedAt: number;
}

/** Deterministic metrics, computed once at boot. */
export function buildMetrics(history: MarketHistory): unknown {
  const assets = assetInputs(history).map((asset) => ({
    key: asset.key,
    label: asset.label,
    source: asset.series.length > 0 ? 'bundled daily closes' : 'missing',
    bars: asset.series.length,
    from: asset.series[0]?.[0] ?? null,
    to: asset.series[asset.series.length - 1]?.[0] ?? null,
    years: Number(spanYears(asset.series).toFixed(2)),
    cagrPct: Number(cagrPct(asset.series).toFixed(2)),
    annualisedVolatilityPct: Number(annualisedVolatilityPct(asset.series).toFixed(2)),
    maxDrawdownPct: Number(maxDrawdown(asset.series).drawdownPct.toFixed(2)),
    shareOfDaysBelowHalfPeakPct: Number(shareOfDaysBelowPeak(asset.series, 0.5).toFixed(2)),
  }));

  const btc = history.assets.BTC.series;
  const scenarios = ['2016-12-01', '2019-01-01', '2021-11-01', '2024-01-01'].map((start) => {
    const dca = simulateDca(btc, { amountInr: 5_000, startDate: start });
    return {
      startDate: start,
      monthlyInr: 5_000,
      months: dca.contributions.length,
      investedInr: Math.round(dca.investedInr),
      valueInr: Math.round(dca.valueInr),
      multiple: Number(dca.multiple.toFixed(2)),
      xirrPct: dca.xirrPct === null ? null : Number(dca.xirrPct.toFixed(2)),
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    dataSnapshot: { fetchedAt: history.fetchedAt, labelConvention: history.labelConvention },
    validation: history.validation,
    assets,
    dcaScenarios: scenarios,
    tax: {
      vdaRatePct: 30,
      effectiveRateMostFilersPct: Number(effectiveVdaRatePct(20_00_000, 'new').toFixed(2)),
      effectiveRateTopBracketPct: Number(effectiveVdaRatePct(6_00_00_000, 'new').toFixed(2)),
      tdsRatePct: 1,
      lossSetOffAllowed: false,
    },
    caveats: [
      'Educational summary, not investment or tax advice.',
      'Past returns are not indicative of future returns.',
      'Tax figures are for a resident individual and exclude marginal relief and advance-tax interest.',
    ],
  };
}

async function handle(req: IncomingMessage, res: ServerResponse, ctx: AppContext): Promise<void> {
  const { config, history, market } = ctx;
  const method = req.method ?? 'GET';
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const path = url.pathname;

  applySecurityHeaders(res, { https: config.env === 'production' });

  const readOnly = method === 'GET' || method === 'HEAD';
  if (!readOnly) {
    res.setHeader('Allow', 'GET, HEAD');
    await sendText(req, res, 'Method not allowed', { status: 405 });
    return;
  }

  // ------------------------------------------------------------ health
  if (path === '/healthz') {
    await sendJson(req, res, { status: 'ok', uptimeSeconds: Math.round((Date.now() - ctx.startedAt) / 1000) });
    return;
  }

  if (path === '/readyz') {
    const marketStatus = market.status();
    // The site renders from bundled data, so it is ready even when the live feed
    // is down; that degradation is reported rather than failing the check.
    const degraded = marketStatus.consecutiveFailures > 0;
    res.statusCode = 200;
    await sendJson(req, res, {
      status: degraded ? 'degraded' : 'ok',
      historyLoaded: true,
      dataSnapshot: history.fetchedAt,
      liveFeed: marketStatus,
      note: degraded ? 'Serving bundled prices; live feed unavailable.' : 'Live feed healthy.',
    });
    return;
  }

  // ----------------------------------------------------------------- api
  if (path === '/api/price') {
    const spot = await market.getSpot();
    await sendJson(req, res, spot, { cacheControl: 'no-store' });
    return;
  }

  if (path === '/api/metrics') {
    await sendJson(req, res, ctx.metrics, { cacheControl: 'public, max-age=300' });
    return;
  }

  // --------------------------------------------------------------- pages
  if (path === '/' || path === '/index.html') {
    const spot = await market.getSpot();
    const view: ViewContext = { history, spot };
    await sendHtml(req, res, homeView(view), { cacheControl: 'public, max-age=60' });
    return;
  }
  if (path === '/plan') {
    await sendHtml(req, res, planView(history), { cacheControl: 'public, max-age=300' });
    return;
  }
  if (path === '/tips') {
    await sendHtml(req, res, tipsView(), { cacheControl: 'public, max-age=300' });
    return;
  }
  if (path === '/tax') {
    await sendHtml(req, res, taxView(history), { cacheControl: 'public, max-age=300' });
    return;
  }

  // -------------------------------------------------------------- static
  await sendStatic(req, res, config.publicDir, path);
}

export async function createApp(
  config: Config,
  logger: Logger,
  deps: { readonly fetchImpl?: typeof fetch } = {},
): Promise<{ handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>; market: MarketClient }> {
  const history = await loadHistory(config.dataFile);
  const market = createMarketClient({
    config: config.market,
    fallback: fallbackFromSeries(history.assets.BTC.series),
    ...(deps.fetchImpl === undefined ? {} : { fetchImpl: deps.fetchImpl }),
    log: (level, message, meta) => logger[level](message, meta),
  });
  const ctx: AppContext = {
    config,
    history,
    market,
    logger,
    metrics: buildMetrics(history),
    startedAt: Date.now(),
  };

  return {
    market,
    handler: async (req, res) => {
      const requestId = randomUUID();
      const started = process.hrtime.bigint();
      res.setHeader('X-Request-Id', requestId);
      try {
        await handle(req, res, ctx);
      } catch (error) {
        const status = error instanceof HttpError ? error.status : 500;
        const message =
          error instanceof HttpError
            ? error.message
            : 'The server could not complete this request.';
        if (status >= 500) {
          logger.error('request failed', {
            requestId,
            method: req.method,
            url: req.url,
            error: error instanceof Error ? error.message : String(error),
            ...(error instanceof Error && error.stack !== undefined ? { stack: error.stack } : {}),
          });
        }
        if (!res.headersSent) {
          applySecurityHeaders(res, { https: ctx.config.env === 'production' });
          await sendHtml(req, res, errorPage(status, message), { status, cacheControl: 'no-store' });
        } else {
          res.end();
        }
      } finally {
        const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
        logger.info('request', {
          requestId,
          method: req.method,
          path: req.url,
          status: res.statusCode,
          durationMs: Number(durationMs.toFixed(1)),
        });
      }
    },
  };
}

async function main(): Promise<void> {
  let config: Config;
  try {
    config = loadConfig();
  } catch (error) {
    const detail = error instanceof ConfigError ? error.message : String(error);
    process.stderr.write(`Configuration error: ${detail}\n`);
    process.exitCode = 1;
    return;
  }

  const logger = createLogger(config.logLevel, config.env);
  let app;
  try {
    app = await createApp(config, logger);
  } catch (error) {
    const detail = error instanceof DataError ? error.message : String(error);
    logger.error('startup failed', { error: detail });
    process.exitCode = 1;
    return;
  }

  const server = createServer((req, res) => {
    void app.handler(req, res);
  });
  server.headersTimeout = 20_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;

  server.listen(config.port, config.host, () => {
    logger.info('server listening', {
      url: `http://${config.host}:${config.port}`,
      env: config.env,
      node: process.version,
    });
  });

  server.on('error', (error) => {
    logger.error('server error', { error: error.message });
    process.exitCode = 1;
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('shutdown started', { signal });
    const timer = setTimeout(() => {
      logger.warn('shutdown grace period elapsed, forcing exit');
      server.closeAllConnections();
      process.exit(0);
    }, SHUTDOWN_GRACE_MS);
    timer.unref();
    server.close((error) => {
      clearTimeout(timer);
      if (error) {
        logger.error('shutdown error', { error: error.message });
        process.exitCode = 1;
      } else {
        logger.info('shutdown complete');
      }
    });
    server.closeIdleConnections();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Run the server only when this file is the entry point, so tests can import
// `createApp` without binding a port. pathToFileURL handles Windows paths.
const entry = process.argv[1];
const isDirectRun = entry !== undefined && pathToFileURL(entry).href === import.meta.url;

if (isDirectRun) {
  void main();
}
