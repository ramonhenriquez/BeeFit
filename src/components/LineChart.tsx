import { useState } from 'react';

export interface ChartPoint { date: string; value: number; label: string }

const W = 600; const H = 200; const PAD = { l: 44, r: 14, t: 14, b: 26 };
const t = (d: string) => new Date(`${d}T00:00:00`).getTime();
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Single-series trend line. No legend (one series); hover/focus shows a point's label. */
export function LineChart({ points, unit, title }: { points: ChartPoint[]; unit: string; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return <p className="muted small">Add at least two entries to see a trend.</p>;
  const xs = points.map((p) => t(p.date)); const ys = points.map((p) => p.value);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs);
  let y0 = Math.min(...ys); let y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.1 || Math.max(1, y1 * 0.02); y0 -= pad; y1 += pad;
  const sx = (x: number) => PAD.l + ((x - x0) / (x1 - x0 || 1)) * (W - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + (1 - (y - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const fmt = (n: number) => String(Math.round(n * 10) / 10);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(p.value).toFixed(1)}`).join(' ');
  const h = hover === null ? null : points[hover];
  const first = points[0]; const last = points[points.length - 1];
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: from ${fmt(first.value)} ${unit} on ${first.date} to ${fmt(last.value)} ${unit} on ${last.date}, ${points.length} points`}
        onMouseLeave={() => setHover(null)}>
        {[y0 + pad, y1 - pad].map((v, i) => (
          <g key={i}>
            <line className="chart-grid" x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} />
            <text className="chart-axis" x={PAD.l - 6} y={sy(v) + 4} textAnchor="end">{fmt(v)}</text>
          </g>
        ))}
        <text className="chart-axis" x={PAD.l} y={H - 6}>{short(first.date)}</text>
        <text className="chart-axis" x={W - PAD.r} y={H - 6} textAnchor="end">{short(last.date)}</text>
        <path className="chart-line" d={d} />
        {h && <line className="chart-cross" x1={sx(t(h.date))} x2={sx(t(h.date))} y1={PAD.t} y2={H - PAD.b} />}
        {points.map((p, i) => (
          <g key={i}>
            <circle className="chart-dot" cx={sx(xs[i])} cy={sy(p.value)} r={hover === i ? 5 : 4} />
            <circle className="chart-hit" cx={sx(xs[i])} cy={sy(p.value)} r={14} tabIndex={0} aria-label={p.label}
              onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          </g>
        ))}
      </svg>
      <figcaption className="chart-tip small" aria-live="polite">{h ? h.label : `${title} (${unit}). Hover or focus a point for details.`}</figcaption>
    </figure>
  );
}
