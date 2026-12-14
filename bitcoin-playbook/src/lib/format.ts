/**
 * Presentation formatting. Kept free of framework concerns so both the SVG
 * chart builders and the HTML views format numbers identically.
 *
 * Indian digit grouping (lakh/crore) is applied through Intl with the en-IN
 * locale, and every formatter is total: non-finite input renders as an em dash
 * rather than "NaN" leaking into a chart.
 */

const EM_DASH = '—';

const inrFull = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function inr(value: number): string {
  return Number.isFinite(value) ? inrFull.format(value) : EM_DASH;
}

/** Compact Indian notation: ₹8.2 L (lakh) and ₹1.11 Cr (crore). */
export function inrCompact(value: number): string {
  if (!Number.isFinite(value)) return EM_DASH;
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)} L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}k`;
  return `${sign}₹${abs.toFixed(0)}`;
}

export function pct(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return EM_DASH;
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export function pctPlain(value: number, digits = 1): string {
  return Number.isFinite(value) ? `${value.toFixed(digits)}%` : EM_DASH;
}

export function num(value: number, digits = 0): string {
  return Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : EM_DASH;
}

export function btcAmount(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(8)} BTC` : EM_DASH;
}

/** 2016-12-11 -> 11 Dec 2016 */
export function dateShort(iso: string): string {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** 2016-12 -> Dec 2016 */
export function monthShort(iso: string): string {
  const ms = Date.parse(`${iso}-01T00:00:00Z`);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function relativeAge(isoTimestamp: string): string {
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) return 'unknown';
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86_400)}d ago`;
}

/**
 * HTML-escape. Used for every value interpolated into markup; the content
 * modules are ours, but escaping at the boundary is what keeps a future
 * user-supplied field from becoming an XSS hole.
 */
export function esc(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
