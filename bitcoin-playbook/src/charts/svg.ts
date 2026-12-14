/**
 * Minimal dependency-free SVG chart primitives.
 *
 * Charts are rendered on the server as inline SVG: no charting library, no CDN
 * request, no client-side hydration cost, and the output is plain markup that
 * survives copy/paste and prints. Colour comes from CSS custom properties via
 * class names, so the theme is controlled entirely from styles.css.
 *
 * Every numeric helper is defensive: a non-finite value would silently produce
 * an invalid path ("M NaN"), so `finite()` throws instead — a loud failure in a
 * test beats a blank chart in production.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Margin {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export type Point = readonly [number, number];

export function finite(value: number, label = 'value'): number {
  if (!Number.isFinite(value)) throw new RangeError(`${label} must be finite, got ${value}`);
  return value;
}

/** Round to a fixed number of decimals to keep the markup small. */
function r(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(finite(value) * factor) / factor;
}

export function svgDocument(options: {
  readonly width: number;
  readonly height: number;
  readonly title: string;
  readonly desc: string;
  readonly className?: string;
  readonly children: string;
}): string {
  const { width, height, title, desc, className = '', children } = options;
  // A counter, not a slug of the title: two charts with the same title would
  // otherwise emit duplicate ids and break aria-labelledby.
  const id = `chart-${(svgSequence += 1)}`;
  return [
    `<svg class="chart ${className}" viewBox="0 0 ${r(width, 1)} ${r(height, 1)}"`,
    ` width="100%" height="auto" preserveAspectRatio="xMidYMid meet"`,
    ` role="img" aria-labelledby="${id}-title" xmlns="http://www.w3.org/2000/svg">`,
    `<title id="${id}-title">${escapeText(title)}</title>`,
    `<desc>${escapeText(desc)}</desc>`,
    children,
    `</svg>`,
  ].join('');
}

let svgSequence = 0;

export function escapeText(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function scaleLinear(
  domain: readonly [number, number],
  range: readonly [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  if (span === 0) return () => (r0 + r1) / 2;
  return (value: number) => r0 + ((value - d0) / span) * (r1 - r0);
}

export function scaleLog10(
  domain: readonly [number, number],
  range: readonly [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const lo = Math.log10(Math.max(d0, Number.MIN_VALUE));
  const hi = Math.log10(Math.max(d1, Number.MIN_VALUE));
  const span = hi - lo;
  if (span === 0) return () => (r0 + r1) / 2;
  return (value: number) => {
    const safe = Math.max(value, Number.MIN_VALUE);
    return r0 + ((Math.log10(safe) - lo) / span) * (r1 - r0);
  };
}

export function ticksLinear(domain: readonly [number, number], count = 5): number[] {
  const [d0, d1] = domain;
  if (!Number.isFinite(d0) || !Number.isFinite(d1) || d1 <= d0) return [d0];
  const step = niceStep((d1 - d0) / Math.max(count, 1));
  const start = Math.ceil(d0 / step) * step;
  const out: number[] = [];
  for (let v = start; v <= d1 + step * 0.001 && out.length < 40; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

function niceStep(raw: number): number {
  const exponent = Math.floor(Math.log10(raw));
  const base = 10 ** exponent;
  const normalised = raw / base;
  const factor = normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 5 ? 5 : 10;
  return factor * base;
}

/** Log ticks: decade marks, enriched with 2x and 5x when the range is narrow. */
export function ticksLog10(domain: readonly [number, number]): number[] {
  const [d0, d1] = domain;
  if (d0 <= 0 || d1 <= 0) return [];
  const decades: number[] = [];
  for (let e = Math.floor(Math.log10(d0)); e <= Math.ceil(Math.log10(d1)); e += 1) {
    const value = 10 ** e;
    if (value >= d0 * 0.999 && value <= d1 * 1.001) decades.push(value);
  }
  if (decades.length >= 4) return decades;
  const out: number[] = [];
  for (const decade of decades) {
    for (const factor of [1, 2, 5]) {
      const value = decade * factor;
      if (value >= d0 * 0.999 && value <= d1 * 1.001) out.push(value);
    }
  }
  return out.sort((a, b) => a - b);
}

export function pathD(points: readonly Point[], close = false): string {
  if (points.length === 0) return '';
  const parts: string[] = [];
  points.forEach(([x, y], i) => {
    parts.push(`${i === 0 ? 'M' : 'L'}${r(x, 2)} ${r(y, 2)}`);
  });
  if (close) parts.push('Z');
  return parts.join(' ');
}

/**
 * Downsample while preserving extremes: each bucket keeps its min and max in
 * original order, so crashes and spikes survive the reduction. A plain stride
 * would drop exactly the drawdowns this site is about.
 */
export function downsampleExtrema(points: readonly Point[], targetCount: number): Point[] {
  if (points.length <= targetCount || targetCount < 4) return [...points];
  const bucketSize = Math.ceil(points.length / (targetCount / 2));
  const out: Point[] = [];
  for (let start = 0; start < points.length; start += bucketSize) {
    const bucket = points.slice(start, start + bucketSize);
    const firstPoint = bucket[0];
    if (!firstPoint) continue;
    let min = firstPoint;
    let max = firstPoint;
    for (const point of bucket) {
      if (point[1] < min[1]) min = point;
      if (point[1] > max[1]) max = point;
    }
    const ordered = min[0] <= max[0] ? [min, max] : [max, min];
    for (const point of ordered) {
      if (out[out.length - 1] !== point) out.push(point);
    }
  }
  // The final bar carries the current price and the end of the time axis, so it
  // must survive: a chart that stops a few days short reads as stale data.
  const lastPoint = points[points.length - 1];
  if (lastPoint && out[out.length - 1] !== lastPoint) out.push(lastPoint);
  return out;
}

export interface AxisTick {
  readonly value: number;
  readonly position: number;
  readonly label: string;
}

export interface PlotLayout {
  readonly plot: Box;
  readonly x: (value: number) => number;
  readonly y: (value: number) => number;
  readonly xTicks: AxisTick[];
  readonly yTicks: AxisTick[];
  readonly xDomain: readonly [number, number];
  readonly yDomain: readonly [number, number];
}

export interface PlotOptions {
  readonly width: number;
  readonly height: number;
  readonly margin?: Partial<Margin>;
  readonly xDomain: readonly [number, number];
  readonly yDomain: readonly [number, number];
  readonly yScale?: 'linear' | 'log';
  readonly xTickValues?: readonly number[];
  readonly yTickValues?: readonly number[];
  readonly xTickCount?: number;
  readonly yTickCount?: number;
  readonly xFormat: (value: number) => string;
  readonly yFormat: (value: number) => string;
}

export function plot(options: PlotOptions): PlotLayout {
  const margin = { top: 16, right: 16, bottom: 28, left: 56, ...options.margin };
  const plotBox: Box = {
    x: margin.left,
    y: margin.top,
    width: Math.max(1, options.width - margin.left - margin.right),
    height: Math.max(1, options.height - margin.top - margin.bottom),
  };
  const x = scaleLinear(options.xDomain, [plotBox.x, plotBox.x + plotBox.width]);
  const y =
    options.yScale === 'log'
      ? scaleLog10(options.yDomain, [plotBox.y + plotBox.height, plotBox.y])
      : scaleLinear(options.yDomain, [plotBox.y + plotBox.height, plotBox.y]);

  const xValues = options.xTickValues ?? ticksLinear(options.xDomain, options.xTickCount ?? 6);
  const yValues =
    options.yTickValues ??
    (options.yScale === 'log'
      ? ticksLog10(options.yDomain)
      : ticksLinear(options.yDomain, options.yTickCount ?? 5));

  return {
    plot: plotBox,
    x,
    y,
    xTicks: xValues.map((value) => ({ value, position: x(value), label: options.xFormat(value) })),
    yTicks: yValues.map((value) => ({ value, position: y(value), label: options.yFormat(value) })),
    xDomain: options.xDomain,
    yDomain: options.yDomain,
  };
}

export function gridLines(layout: PlotLayout, orientation: 'horizontal' | 'vertical' = 'horizontal'): string {
  const ticks = orientation === 'horizontal' ? layout.yTicks : layout.xTicks;
  return ticks
    .map((tick) => {
      const x1 = orientation === 'horizontal' ? layout.plot.x : tick.position;
      const x2 = orientation === 'horizontal' ? layout.plot.x + layout.plot.width : tick.position;
      const y1 = orientation === 'horizontal' ? tick.position : layout.plot.y;
      const y2 = orientation === 'horizontal' ? tick.position : layout.plot.y + layout.plot.height;
      return `<line class="c-grid" x1="${r(x1, 1)}" y1="${r(y1, 1)}" x2="${r(x2, 1)}" y2="${r(y2, 1)}" />`;
    })
    .join('');
}

export function axisTicks(layout: PlotLayout): string {
  const xLabels = layout.xTicks
    .map(
      (tick) =>
        `<text class="c-tick-label" x="${r(tick.position, 1)}" y="${r(layout.plot.y + layout.plot.height + 16, 1)}" text-anchor="middle">${escapeText(tick.label)}</text>`,
    )
    .join('');
  const yLabels = layout.yTicks
    .map(
      (tick) =>
        `<text class="c-tick-label" x="${r(layout.plot.x - 8, 1)}" y="${r(tick.position + 4, 1)}" text-anchor="end">${escapeText(tick.label)}</text>`,
    )
    .join('');
  return xLabels + yLabels;
}

export function frame(layout: PlotLayout): string {
  return `<rect class="c-frame" x="${r(layout.plot.x, 1)}" y="${r(layout.plot.y, 1)}" width="${r(layout.plot.width, 1)}" height="${r(layout.plot.height, 1)}" />`;
}

export function lineMark(points: readonly Point[], className = 'c-line', strokeWidth = 1.8): string {
  if (points.length < 2) return '';
  return `<path class="${className}" d="${pathD(points)}" fill="none" stroke-width="${r(strokeWidth, 2)}" vector-effect="non-scaling-stroke" />`;
}

export function areaMark(
  points: readonly Point[],
  baselineY: number,
  className = 'c-area',
): string {
  if (points.length < 2) return '';
  const first = points[0]!;
  const lastPoint = points[points.length - 1]!;
  const d = `${pathD(points)} L${r(lastPoint[0], 2)} ${r(baselineY, 2)} L${r(first[0], 2)} ${r(baselineY, 2)} Z`;
  return `<path class="${className}" d="${d}" stroke="none" />`;
}

export function markerLine(
  x: number,
  y1: number,
  y2: number,
  label: string,
  className = 'c-marker',
): string {
  return [
    `<line class="${className}" x1="${r(x, 1)}" y1="${r(y1, 1)}" x2="${r(x, 1)}" y2="${r(y2, 1)}" stroke-dasharray="3 3" />`,
    `<text class="c-marker-label" x="${r(x, 1)}" y="${r(y1 - 4, 1)}" text-anchor="middle">${escapeText(label)}</text>`,
  ].join('');
}

export function pointMark(
  x: number,
  y: number,
  label: string,
  className = 'c-point',
  anchor: 'start' | 'middle' | 'end' = 'middle',
): string {
  // Anchor matters at the edges: a centred label on the final bar overflows the
  // plot and gets clipped by the chart frame.
  const dx = anchor === 'end' ? -7 : anchor === 'start' ? 7 : 0;
  return [
    `<circle class="${className}" cx="${r(x, 1)}" cy="${r(y, 1)}" r="3.5" />`,
    `<text class="c-annotation" x="${r(x + dx, 1)}" y="${r(y - 8, 1)}" text-anchor="${anchor}">${escapeText(label)}</text>`,
  ].join('');
}

export interface BarDatum {
  readonly label: string;
  readonly value: number;
  readonly className?: string;
}

export function barChart(options: {
  readonly width: number;
  readonly height: number;
  readonly data: readonly BarDatum[];
  readonly format: (value: number) => string;
  readonly title: string;
  readonly desc: string;
  readonly zeroBaseline?: boolean;
}): string {
  const { width, height, data, format, title, desc, zeroBaseline = true } = options;
  const values = data.map((d) => d.value);
  const maxValue = Math.max(...values, 0);
  const minValue = zeroBaseline ? 0 : Math.min(...values, 0);
  const layout = plot({
    width,
    height,
    margin: { top: 20, right: 12, bottom: 42, left: 60 },
    xDomain: [0, data.length],
    yDomain: [minValue, maxValue === minValue ? minValue + 1 : maxValue],
    xTickValues: [],
    yFormat: format,
    xFormat: () => '',
  });
  const bandWidth = layout.plot.width / Math.max(data.length, 1);
  const barWidth = Math.min(bandWidth * 0.62, 64);
  const zeroY = layout.y(Math.max(0, minValue));

  const bars = data
    .map((datum, index) => {
      const centre = layout.plot.x + bandWidth * (index + 0.5);
      const valueY = layout.y(datum.value);
      const top = Math.min(valueY, zeroY);
      const barHeight = Math.max(1, Math.abs(zeroY - valueY));
      return [
        `<rect class="c-bar ${datum.className ?? ''}" x="${r(centre - barWidth / 2, 1)}" y="${r(top, 1)}" width="${r(barWidth, 1)}" height="${r(barHeight, 1)}" rx="3" />`,
        `<text class="c-bar-value" x="${r(centre, 1)}" y="${r(top - 6, 1)}" text-anchor="middle">${escapeText(format(datum.value))}</text>`,
        `<text class="c-tick-label" x="${r(centre, 1)}" y="${r(layout.plot.y + layout.plot.height + 16, 1)}" text-anchor="middle">${escapeText(datum.label)}</text>`,
      ].join('');
    })
    .join('');

  return svgDocument({
    width,
    height,
    title,
    desc,
    children: gridLines(layout) + frame(layout) + axisTicks(layout) + bars,
  });
}

export interface DonutSegment {
  readonly label: string;
  readonly value: number;
  readonly className: string;
}

export function donutChart(options: {
  readonly size: number;
  readonly segments: readonly DonutSegment[];
  readonly centreLabel: string;
  readonly centreSub: string;
  readonly title: string;
  readonly desc: string;
}): string {
  const { size, segments, centreLabel, centreSub, title, desc } = options;
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = size / 2 - 6;
  const inner = radius * 0.62;
  const cx = size / 2;
  const cy = size / 2;

  if (total <= 0) {
    return svgDocument({ width: size, height: size, title, desc, children: '' });
  }

  let angle = -Math.PI / 2;
  const arcs = segments
    .filter((segment) => segment.value > 0)
    .map((segment) => {
      const sweep = (segment.value / total) * Math.PI * 2;
      const start = angle;
      const end = angle + sweep;
      angle = end;
      const large = sweep > Math.PI ? 1 : 0;
      const x1 = cx + Math.cos(start) * radius;
      const y1 = cy + Math.sin(start) * radius;
      const x2 = cx + Math.cos(end) * radius;
      const y2 = cy + Math.sin(end) * radius;
      const x3 = cx + Math.cos(end) * inner;
      const y3 = cy + Math.sin(end) * inner;
      const x4 = cx + Math.cos(start) * inner;
      const y4 = cy + Math.sin(start) * inner;
      const d = `M${r(x1, 2)} ${r(y1, 2)} A${r(radius, 2)} ${r(radius, 2)} 0 ${large} 1 ${r(x2, 2)} ${r(y2, 2)} L${r(x3, 2)} ${r(y3, 2)} A${r(inner, 2)} ${r(inner, 2)} 0 ${large} 0 ${r(x4, 2)} ${r(y4, 2)} Z`;
      return `<path class="c-arc ${segment.className}" d="${d}" />`;
    })
    .join('');

  const centre = [
    `<text class="c-donut-value" x="${r(cx, 1)}" y="${r(cy + 2, 1)}" text-anchor="middle">${escapeText(centreLabel)}</text>`,
    `<text class="c-donut-sub" x="${r(cx, 1)}" y="${r(cy + 20, 1)}" text-anchor="middle">${escapeText(centreSub)}</text>`,
  ].join('');

  return svgDocument({ width: size, height: size, title, desc, children: arcs + centre });
}

export interface WaterfallColumn {
  readonly label: string;
  /** Value the bar starts from (cumulative level before this step). */
  readonly from: number;
  /** Value the bar ends at (cumulative level after this step). */
  readonly to: number;
  /** Positive amount shown above the bar. */
  readonly labelValue: number;
  readonly className: string;
  /** A total bar runs from zero; a delta bar floats between two levels. */
  readonly isTotal: boolean;
}

/**
 * Waterfall: cumulative steps with connector lines between them.
 *
 * The connector is what makes a waterfall readable — without it the floating
 * delta bars give no sense of how the running total moves from step to step.
 */
export function waterfallChart(options: {
  readonly width: number;
  readonly height: number;
  readonly columns: readonly WaterfallColumn[];
  readonly format: (value: number) => string;
  readonly title: string;
  readonly desc: string;
}): string {
  const { width, height, columns, format, title, desc } = options;
  if (columns.length === 0) {
    return svgDocument({ width, height, title, desc, children: '' });
  }
  const levels = columns.flatMap((column) => [column.from, column.to]);
  const maxValue = Math.max(...levels, 0);
  const layout = plot({
    width,
    height,
    margin: { top: 26, right: 14, bottom: 46, left: 66 },
    xDomain: [0, columns.length],
    yDomain: [0, maxValue > 0 ? maxValue * 1.08 : 1],
    xTickValues: [],
    yFormat: format,
    xFormat: () => '',
  });
  const bandWidth = layout.plot.width / columns.length;
  const barWidth = Math.min(bandWidth * 0.56, 68);
  const centreOf = (index: number) => layout.plot.x + bandWidth * (index + 0.5);

  const bars = columns
    .map((column, index) => {
      const centre = centreOf(index);
      const top = layout.y(Math.max(column.from, column.to));
      const bottom = layout.y(Math.min(column.from, column.to));
      const barHeight = Math.max(2, bottom - top);
      return [
        `<rect class="c-bar ${column.className}" x="${r(centre - barWidth / 2, 1)}" y="${r(top, 1)}" width="${r(barWidth, 1)}" height="${r(barHeight, 1)}" rx="3" />`,
        `<text class="c-bar-value" x="${r(centre, 1)}" y="${r(top - 7, 1)}" text-anchor="middle">${escapeText(format(column.labelValue))}</text>`,
        `<text class="c-tick-label" x="${r(centre, 1)}" y="${r(layout.plot.y + layout.plot.height + 18, 1)}" text-anchor="middle">${escapeText(column.label)}</text>`,
      ].join('');
    })
    .join('');

  const connectors = columns
    .slice(0, -1)
    .map((column, index) => {
      const level = layout.y(column.to);
      const x1 = centreOf(index) + barWidth / 2;
      const x2 = centreOf(index + 1) - barWidth / 2;
      return `<line class="c-connector" x1="${r(x1, 1)}" y1="${r(level, 1)}" x2="${r(x2, 1)}" y2="${r(level, 1)}" stroke-dasharray="3 3" />`;
    })
    .join('');

  return svgDocument({
    width,
    height,
    title,
    desc,
    children: gridLines(layout) + frame(layout) + connectors + bars + axisTicks(layout),
  });
}
