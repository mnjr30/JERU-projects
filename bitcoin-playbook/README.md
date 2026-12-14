# Bitcoin Playbook

A web service that collects the practical advice on Bitcoin for one specific reader — a
30-year-old salaried employee at a private company in India — and backs every claim with either
real market data or a citation to the Income Tax Department.

It is a **Node.js service with zero runtime dependencies**. Charts are hand-built SVG rendered on
the server; there is no charting library, no CDN, no build step, and no client-side framework.

---

## What it does

| Page | Contents |
| --- | --- |
| `/` | Live price, the 10-year risk record, a drawdown chart, a comparison against the Nifty 50 and gold, and the five non-negotiable rules. |
| `/plan` | The order of operations, an allocation model, a SIP calculator that runs on the real price series, custody decision tree, transaction flow, and a first-30-days checklist. |
| `/tips` | All 50 tips across 8 categories, filterable by category, priority and free text. |
| `/tax` | The Indian VDA tax model, a calculator, the effective-rate ladder, the TDS drag, hold-versus-churn simulation, and an FAQ. |
| `/api/price` | Live spot price JSON (cached, with a documented degradation path). |
| `/api/metrics` | Deterministic metrics computed at boot. |
| `/healthz`, `/readyz` | Liveness and readiness. |

---

## Quick start

Requires **Node.js 24 or newer** (developed and tested on Node 26.12.1). There is nothing to
install to run the service.

```bash
node --version          # expect v24+ (v26.12.1 used here)
npm start               # serves http://127.0.0.1:5173
npm run dev             # same, with --watch
```

No configuration is required. Copy `.env.example` to `.env` only if you want to change the port,
the log level, or the market API base.

### Development commands

```bash
npm test                # node:test suite (85 tests)
npm run typecheck       # tsc --noEmit, strict
npm run check           # typecheck + tests
npm run refresh-data    # re-ingest real market history into src/data/btc-history.json
```

### Starting automatically with Hermes

The service is wired to start with Hermes via a **shell hook** on the `on_session_open`
event, which fires once each time a client (Desktop, CLI, TUI) creates or opens a local
session. So the page is already running by the time you open a chat.

`scripts/hermes-start.sh` does the work and is deliberately defensive:

- **Idempotent** — it probes `/healthz` first, so repeated session opens cannot start
  duplicate servers. It is the health check, not a pidfile, that decides.
- **Fast and silent** — it returns in well under a second and prints nothing, because a
  hook's stdout is parsed as a dispatcher response and its timeout is enforced.
- **Never fails the agent** — every failure path (no Node, missing server, unwritable log
  dir) exits 0 quietly.
- **Detached** — the server is started with `nohup … &` plus `disown`, so it outlives the
  hook subprocess.
- **Finds Node itself** — Hermes ships Node under a *versioned* directory, so the script
  globs `hermes/tools/node-*/node.exe` rather than hardcoding a version an update would
  rename.

The configuration lives in the active profile's `config.yaml`:

```yaml
hooks:
  on_session_open:
    - command: C:/Users/manoj/bitcoin-playbook/scripts/hermes-start.sh
      timeout: 30
```

Manage it with:

```bash
bash scripts/hermes-stop.sh    # stop it (uses the recorded Windows PID)
hermes hooks list              # show the hook and its consent status
hermes hooks doctor            # verify exec bit, consent, and script drift
hermes hooks test on_session_open   # fire the event manually
```

Two things to know if you edit the hook:

- **Consent is per `(event, command)` pair and is bound to the script's mtime.** Editing
  `hermes-start.sh` invalidates the approval (`hermes hooks doctor` will say so) and the
  hook is then *skipped*, not silently run. Re-approve with
  `hermes hooks revoke <path>` followed by any foreground `hermes chat`, which prompts.
- The `.run/server.pid` file records the **Windows** PID, not the MSYS one, so `taskkill`
  can use it. A raw `$!` from Git Bash would not work.

TypeScript runs natively via Node's type stripping, so there is no compile step in either
development or production. `typescript` and `@types/node` are dev-only dependencies used for
`npm run typecheck`.

---

## Architecture

A modular monolith with the dependency direction pointing inward:

```
src/
├─ server.ts            HTTP routing, lifecycle, graceful shutdown
├─ config.ts            env parsing + validation, fails fast at boot
├─ domain/              PURE logic — no I/O, no clock, fully unit-tested
│  ├─ metrics.ts        returns, volatility, drawdown, XIRR, DCA, hold-vs-churn
│  └─ tax.ts            India's VDA regime as documented functions
├─ market/client.ts     live price: timeout, bounded retry, TTL cache, stale fallback
├─ data/load.ts         runtime validation of the bundled history file
├─ charts/              svg.ts primitives → charts.ts data charts, diagrams.ts layouts
├─ content/             the tips dataset, tax facts and sources
├─ views/               HTML rendering, one module per page
└─ http/respond.ts      security headers, gzip, safe static serving
public/                 styles.css, app.js (progressive enhancement), favicon
test/                   unit, chart, content, data-integrity and HTTP integration tests
scripts/                one-off data ingestion
```

**Why the domain layer is pure.** Every number on the site — CAGR, volatility, maximum drawdown,
XIRR, the DCA ledger, the tax computation — is a deterministic function of its inputs. That makes
the figures testable without a browser or a network, and it means the server-rendered chart and the
browser calculator produce identical answers from the same series. The test suite asserts this:
the client and server DCA implementations are checked against each other.

---

## Data provenance

Every chart is drawn from real daily closing prices fetched at build time and committed, so the
site renders identically offline.

| Series | Source | Bars | Window |
| --- | --- | --- | --- |
| Bitcoin (INR) | Yahoo Finance chart API, `BTC-INR` | 3,653 | Dec 2016 – Dec 2026 |
| Nifty 50 | Yahoo Finance chart API, `^NSEI` | 2,467 | Dec 2016 – Dec 2026 |
| Gold ETF | Yahoo Finance chart API, `GOLDBEES.NS` | 2,469 | Dec 2016 – Dec 2026 |

The Bitcoin series is **cross-checked against a second independent provider** (CoinGecko) over the
most recent 365 days. Two data-engineering details are handled explicitly rather than silently:

1. **Labelling convention.** Yahoo labels a daily bar by the day it covers; CoinGecko labels the
   same price with the next calendar date. Compared naively the two disagree by a mean of 1.68%;
   once the one-day offset is applied they agree to **0.072%**. The residual is intraday snapshot
   timing on a high-volatility asset, not a data error. Both figures are recorded in the data file.
2. **Bad prints.** Two corrupt bars in the gold ETF feed (a quote at ~1% of its real price for two
   days, then snapping back) are rejected during ingestion by a median-of-neighbours despike that
   only removes a value which is both extreme *and* fully reverts — so a genuine crash survives.
   Every rejection is logged and stored in the data file rather than smoothed away.

The test suite enforces the integrity of that data: series must be ascending, uniquely dated and
strictly positive; the Bitcoin series must be gap-free (it trades 24/7); and the stored summary
statistics must agree with the metrics module recomputed from the raw series.

Live prices come from the CoinGecko public API. The free tier caps history at 365 days, which is
why it validates the long series rather than supplying it.

---

## Tax content

The tax model covers a **resident individual** for FY 2026-27 / AY 2027-28 and is cited to primary
sources:

- **30% flat** on income from the transfer of a VDA, regardless of slab.
- **Only the cost of acquisition** is deductible — no fees, no interest, no expenses.
- **Losses can never be set off**, against other income, against other VDA gains, or carried
  forward. A loss is reported as nil in Schedule VDA.
- **1% TDS on the sale consideration** (not the gain) above ₹50,000 a year for an individual
  without business income, ₹10,000 for other payers.
- **Schedule VDA** in ITR-2 or ITR-3, transaction by transaction; Schedule FA if the holdings are
  offshore.
- Renumbered by the Income-tax Act, 2025 from 1 April 2026 (s.194 Table Sl. No. 4 and s.393(1)
  Table Sl. No. 8(vi)); Budget 2026 left the regime unchanged.

**What the model deliberately does not do**, because doing it wrong would be worse than not doing
it: marginal relief at surcharge thresholds, allocation of surcharge between salary and capital
gains, advance-tax interest under s.234B/234C, and any taxpayer other than a resident individual.
Every surface that shows these numbers carries that caveat.

---

## Security

- **Strict Content-Security-Policy** — `default-src 'none'` with no third-party origins anywhere,
  which is only possible because the charts are inline SVG and the assets are local.
- `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`; HSTS only when `NODE_ENV=production`.
- **Static file serving** guards against traversal by resolving the path and checking containment
  (not string prefixes), rejecting null bytes, and serving only an allowlist of extensions.
- **All interpolated values are HTML-escaped**, including SVG titles and descriptions.
- **No secrets**: the service needs no API key to run. `MARKET_API_KEY` is optional, never logged,
  and `.env` is gitignored.
- **Outbound calls** carry a hard timeout, bounded retries with exponential backoff and jitter,
  and never retry a 4xx. A failing upstream cannot fail a page — the bundled close is served with
  `stale: true` and the UI says so.
- Errors never leak stack traces or internal paths to the client.

---

## Operations

- **Structured logs** — one JSON object per line when `NODE_ENV=production`, with a per-request
  correlation id returned in `X-Request-Id`.
- **Graceful shutdown** on `SIGTERM`/`SIGINT`: stop accepting connections, drain in-flight
  requests, force-close after a 10-second grace period.
- **`/healthz`** is liveness only. **`/readyz`** reports readiness and separately reports live-feed
  health as `ok` or `degraded` — the site renders from bundled data, so a dead price feed degrades
  the page rather than failing the check.
- Responses are gzipped when the client accepts it; static assets carry an `ETag` and revalidate
  with `304`.

### Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `5173` | `0` picks a free port (used by the tests) |
| `HOST` | `127.0.0.1` | |
| `NODE_ENV` | `development` | `production` enables JSON logs and HSTS |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` |
| `MARKET_API_BASE` | `https://api.coingecko.com/api/v3` | |
| `MARKET_API_KEY` | unset | Optional; raises the upstream rate limit |
| `MARKET_TIMEOUT_MS` | `8000` | Per-attempt timeout |
| `MARKET_CACHE_TTL_MS` | `60000` | Fresh-price TTL |
| `MARKET_STALE_TTL_MS` | `86400000` | How long a stale price may still be served |
| `MARKET_MAX_RETRIES` | `2` | Retries after the first attempt |

---

## Testing

85 tests across six files, run with the built-in `node:test` runner and no test framework:

| File | Covers |
| --- | --- |
| `metrics.test.ts` | Returns, volatility, drawdown, XIRR, DCA, hold-vs-churn, and degenerate inputs |
| `tax.test.ts` | Rate, surcharge bands, regime difference, cess ordering, TDS thresholds and the loss rule |
| `charts.test.ts` | SVG well-formedness, no `NaN`/`undefined` leakage, escaping, downsampling fidelity, label collision, edge anchoring |
| `content.test.ts` | Tip integrity, unique ids, category coverage, and that every cited source resolves and every content source is cited |
| `data.test.ts` | Bundled-data integrity, gap-free Bitcoin series, and stored stats agreeing with recomputed metrics |
| `server.test.ts` | Real HTTP against an ephemeral port: status codes, security headers, CSP, gzip, `304`, `HEAD`, traversal refusal, and degradation when the price feed fails |

The HTTP tests stub the upstream feed, so the suite is deterministic and never touches the network.

---

## Limitations

- **Not investment or tax advice.** It is an educational summary of published rules and public
  market data. Crypto is volatile, is not legal tender in India, and carries no investor
  protection.
- Historical returns are not a forecast. The Bitcoin series starts in December 2016, which was an
  unusually favourable entry point; the site says so on the page.
- The tax model covers a resident individual only, and excludes the items listed above.
- The hold-versus-churn simulation applies 30% tax plus cess to every positive monthly realisation
  and ignores losing months, which is what the loss set-off ban does. It excludes brokerage, spread
  and TDS cash-flow timing. It illustrates the rule; it is not a forecast.
- Single-process, in-memory cache. For multiple instances, move the price cache to a shared store.

---

## Licence and attribution

Market data belongs to its providers (Yahoo Finance, CoinGecko) and is used here for
non-commercial educational display. Tax content quotes the Income Tax Department, Government of
India, and is cited with links on every claim.
