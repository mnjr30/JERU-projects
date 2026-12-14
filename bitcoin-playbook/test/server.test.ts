/**
 * Server integration tests. A real HTTP server is started on an ephemeral port
 * and driven with real requests; the upstream price feed is stubbed so the suite
 * is deterministic and never depends on the network.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createApp } from '../src/server.ts';
import { loadConfig } from '../src/config.ts';
import { createLogger } from '../src/lib/logger.ts';

function fakeFetch(payload: unknown, status = 200): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch;
}

const GOOD_PRICE = {
  bitcoin: {
    inr: 4_330_000,
    inr_24h_change: -2.5,
    inr_market_cap: 8.7e13,
    last_updated_at: Math.floor(Date.now() / 1000),
  },
};

async function withServer(
  run: (base: string) => Promise<void>,
  options: { readonly fetchImpl?: typeof fetch } = {},
): Promise<void> {
  const config = loadConfig({
    NODE_ENV: 'test',
    PORT: '0',
    HOST: '127.0.0.1',
    LOG_LEVEL: 'error',
  });
  const app = await createApp(config, createLogger('error', 'test'), {
    fetchImpl: options.fetchImpl ?? fakeFetch(GOOD_PRICE),
  });
  const server: Server = createServer((req, res) => {
    void app.handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('the app boots from the bundled data file', async () => {
  const config = loadConfig({ NODE_ENV: 'test' });
  assert.ok(config.dataFile.endsWith('btc-history.json'));
  const app = await createApp(config, createLogger('error', 'test'), { fetchImpl: fakeFetch(GOOD_PRICE) });
  assert.equal(typeof app.handler, 'function');
});

test('every page renders with a 200 and the security headers', async () => {
  await withServer(async (base) => {
    for (const path of ['/', '/plan', '/tips', '/tax']) {
      const response = await fetch(`${base}${path}`);
      assert.equal(response.status, 200, `${path} should return 200`);
      assert.match(response.headers.get('content-type') ?? '', /text\/html/);
      const csp = response.headers.get('content-security-policy') ?? '';
      assert.match(csp, /default-src 'none'/);
      assert.match(csp, /script-src 'self'/);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(response.headers.get('x-frame-options'), 'DENY');
      const html = await response.text();
      assert.ok(html.startsWith('<!doctype html>'), `${path} should be a full document`);
      assert.ok(!html.includes('NaN'), `${path} contains NaN`);
      assert.ok(html.includes('Not investment or tax advice'), `${path} is missing the disclaimer`);
    }
  });
});

test('the overview renders the live price from the stubbed feed', async () => {
  await withServer(async (base) => {
    const html = await (await fetch(`${base}/`)).text();
    assert.ok(html.includes('data-live-price'), 'the live price hook is missing');
    // 4330000 formatted with Indian digit grouping: ₹43,30,000.
    assert.ok(html.includes('43,30,000'), 'the stubbed price should be rendered');
  });
});

test('pages render on bundled prices when the live feed is down', async () => {
  const failing = (async () => {
    throw new Error('network down');
  }) as unknown as typeof fetch;

  await withServer(
    async (base) => {
      const response = await fetch(`${base}/`);
      assert.equal(response.status, 200, 'the page must still render');
      const html = await response.text();
      assert.ok(!html.includes('NaN'));
      assert.ok(html.includes('Live feed unavailable'), 'the degradation should be disclosed');

      const ready = await fetch(`${base}/readyz`);
      assert.equal(ready.status, 200, 'readiness must not fail when only the feed is down');
      const body = (await ready.json()) as { status: string };
      assert.equal(body.status, 'degraded');
    },
    { fetchImpl: failing },
  );
});

test('/healthz reports liveness', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { status: string; uptimeSeconds: number };
    assert.equal(body.status, 'ok');
    assert.ok(body.uptimeSeconds >= 0);
  });
});

test('/api/price returns the spot payload', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/price`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/);
    const body = (await response.json()) as { priceInr: number; source: string; stale: boolean };
    assert.equal(body.priceInr, 4_330_000);
    assert.equal(body.source, 'live');
    assert.equal(body.stale, false);
  });
});

test('/api/price never 500s when upstream fails', async () => {
  const failing = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch;
  await withServer(
    async (base) => {
      const response = await fetch(`${base}/api/price`);
      assert.equal(response.status, 200);
      const body = (await response.json()) as { priceInr: number; stale: boolean; source: string };
      assert.ok(body.priceInr > 0);
      assert.equal(body.stale, true);
      assert.ok(['stale-cache', 'bundled'].includes(body.source));
    },
    { fetchImpl: failing },
  );
});

test('/api/metrics exposes the computed metrics with caveats', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/metrics`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      assets: { key: string; cagrPct: number; maxDrawdownPct: number }[];
      dcaScenarios: unknown[];
      caveats: string[];
    };
    assert.equal(body.assets.length, 3);
    const btc = body.assets.find((a) => a.key === 'BTC');
    assert.ok(btc && btc.maxDrawdownPct < -50, 'Bitcoin should show a severe drawdown');
    assert.ok(body.dcaScenarios.length >= 4);
    assert.ok(body.caveats.length >= 3);
  });
});

test('unknown paths return 404 and non-GET methods return 405', async () => {
  await withServer(async (base) => {
    const notFound = await fetch(`${base}/does-not-exist`);
    assert.equal(notFound.status, 404);
    assert.ok((await notFound.text()).includes('Page not found'));

    const wrongMethod = await fetch(`${base}/`, { method: 'POST' });
    assert.equal(wrongMethod.status, 405);
    assert.equal(wrongMethod.headers.get('allow'), 'GET, HEAD');
  });
});

test('static assets are served with an ETag and revalidate with 304', async () => {
  await withServer(async (base) => {
    const first = await fetch(`${base}/styles.css`);
    assert.equal(first.status, 200);
    assert.match(first.headers.get('content-type') ?? '', /text\/css/);
    const etag = first.headers.get('etag');
    assert.ok(etag, 'an ETag should be set');
    await first.text();

    const second = await fetch(`${base}/styles.css`, { headers: { 'if-none-match': etag } });
    assert.equal(second.status, 304);
  });
});

test('the app script and favicon are reachable', async () => {
  await withServer(async (base) => {
    for (const [path, type] of [
      ['/app.js', /javascript/],
      ['/favicon.svg', /image\/svg/],
    ] as const) {
      const response = await fetch(`${base}${path}`);
      assert.equal(response.status, 200, `${path} should be served`);
      assert.match(response.headers.get('content-type') ?? '', type);
    }
  });
});

test('path traversal is refused', async () => {
  await withServer(async (base) => {
    for (const attempt of [
      '/../package.json',
      '/..%2Fpackage.json',
      '/%2e%2e%2fpackage.json',
      '/subdir/../../package.json',
    ]) {
      const response = await fetch(`${base}${attempt}`, { redirect: 'manual' });
      assert.ok(
        response.status === 403 || response.status === 404,
        `${attempt} should be refused, got ${response.status}`,
      );
      const text = await response.text();
      assert.ok(!text.includes('"devDependencies"'), `${attempt} leaked a file outside public/`);
    }
  });
});

test('unsupported static file types are not served', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/anything.env`);
    assert.equal(response.status, 404);
  });
});

test('responses are gzipped when the client accepts it', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/tips`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(response.headers.get('content-encoding'), 'gzip');
    assert.equal(response.headers.get('vary'), 'Accept-Encoding');
    const html = await response.text();
    assert.ok(html.includes('<!doctype html>'), 'the gzipped body should decode');
  });
});

test('HEAD requests return headers with no body', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/tips`, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.ok(Number(response.headers.get('content-length')) > 1_000);
    assert.equal(await response.text(), '');
  });
});

test('every response carries a request id for correlation', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/healthz`);
    assert.match(response.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
  });
});

test('no inline style attributes are emitted, which the CSP would silently block', async () => {
  // style-src 'self' without 'unsafe-inline' blocks style attributes, so an
  // inline style is not a styling choice — it is a rule that never applies.
  const { readFile } = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  const appJs = await readFile(fileURLToPath(new URL('../public/app.js', import.meta.url)), 'utf8');
  assert.ok(!appJs.includes('style="'), 'public/app.js must not build inline style attributes');

  await withServer(async (base) => {
    for (const path of ['/', '/plan', '/tips', '/tax']) {
      const html = await (await fetch(`${base}${path}`)).text();
      assert.ok(!/ style="/.test(html), `${path} contains an inline style attribute`);
    }
  });
});

test('the pages expose the data block the client calculators need', async () => {
  await withServer(async (base) => {
    const plan = await (await fetch(`${base}/plan`)).text();
    assert.ok(plan.includes('id="page-data"'), 'the plan page needs its data block');
    const match = /<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/.exec(plan);
    assert.ok(match, 'the data block should be parseable');
    const data = JSON.parse(match[1]!) as { series: [string, number][]; defaultMonthly: number };
    assert.ok(data.series.length > 1_000, 'the full series should be embedded');
    assert.equal(data.defaultMonthly, 5_000);

    const tax = await (await fetch(`${base}/tax`)).text();
    assert.ok(tax.includes('id="page-data"'), 'the tax page needs its data block');
  });
});
