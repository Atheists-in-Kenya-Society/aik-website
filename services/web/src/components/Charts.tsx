/** Lightweight, theme-consistent SVG charts (no chart dependency). */
const ORANGE = "#F7941E";
const NAVY = "#1A114B";
const SAND = "#D8A24A";
const SLATE = "#5B6470";
const SAGE = "#3E7C59";

export interface Segment {
  label: string;
  value: number;
  color?: string;
}

const PALETTE = [ORANGE, NAVY, SAND, SAGE, SLATE, "#B91C1C"];

export function Donut({ segments, size = 150 }: { segments: Segment[]; size?: number }) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (!total) return <p className="muted">No data yet.</p>;
  const r = 52;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="chart-row">
      <svg width={size} height={size} viewBox="0 0 128 128" role="img" aria-label="Donut chart">
        <circle cx="64" cy="64" r={r} fill="none" stroke="#EDE7DA" strokeWidth="20" />
        {segments.map((seg, i) => {
          const frac = seg.value / total;
          const dash = frac * c;
          const el = (
            <circle
              key={i}
              cx="64" cy="64" r={r} fill="none"
              stroke={seg.color ?? PALETTE[i % PALETTE.length]}
              strokeWidth="20"
              strokeDasharray={`${Math.max(0, dash - 2)} ${c - dash + 2}`}
              strokeDashoffset={-acc * c}
              transform="rotate(-90 64 64)"
            />
          );
          acc += frac;
          return el;
        })}
      </svg>
      <ul className="chart-legend">
        {segments.map((seg, i) => (
          <li key={i}>
            <span className="legend-dot" style={{ background: seg.color ?? PALETTE[i % PALETTE.length] }} />
            {seg.label}: <strong>{seg.value.toLocaleString()}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({ items, format }: { items: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="muted">No data yet.</p>;
  return (
    <div className="bar-list">
      {items.map((i) => (
        <div key={i.label} className="bar-row">
          <span className="bar-label" title={i.label}>{i.label}</span>
          <span className="bar-track"><span className="bar-fill" style={{ width: `${(100 * i.value) / max}%` }} /></span>
          <strong>{format ? format(i.value) : i.value.toLocaleString()}</strong>
        </div>
      ))}
    </div>
  );
}

export function LineChart({
  labels, values, label, height = 180, format,
}: {
  labels: string[];
  values: number[];
  label: string;
  height?: number;
  format?: (n: number) => string;
}) {
  const width = 640;
  const pad = 36;
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const points = values.map((v, i) => `${pad + i * stepX},${height - pad - (v / max) * (height - pad * 2)}`);
  const area = `${pad},${height - pad} ${points.join(" ")} ${pad + stepX * (values.length - 1)},${height - pad}`;
  const fmt = format ?? ((n: number) => n.toLocaleString());
  return (
    <figure className="chart-figure">
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={label} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={pad} x2={width - pad} y1={height - pad - f * (height - pad * 2)} y2={height - pad - f * (height - pad * 2)} stroke="#E7E0CF" strokeDasharray="3 4" />
        ))}
        <polygon points={area} fill="rgba(247,148,30,.18)" />
        <polyline points={points.join(" ")} fill="none" stroke={NAVY} strokeWidth="2.5" strokeLinejoin="round" />
        <text x={pad} y={16} fontSize="12" fill={SLATE}>{fmt(max)}</text>
        <text x={pad} y={height - 8} fontSize="11" fill={SLATE}>{labels[0] ?? ""}</text>
        <text x={width - pad} y={height - 8} fontSize="11" fill={SLATE} textAnchor="end">{labels[labels.length - 1] ?? ""}</text>
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
