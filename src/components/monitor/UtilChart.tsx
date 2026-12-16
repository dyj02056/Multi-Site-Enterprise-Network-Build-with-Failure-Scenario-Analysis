import type { LinkDef } from '@/lib/monitor';

export interface Series { id: string; values: (number | null)[] }
interface Props {
  links: LinkDef[];
  series: Series[];
  steps: string[];
  current: number;
  warn: number;
  crit: number;
}

const W = 640, H = 260, L = 44, R = 16, T = 16, B = 40;
// colour + dash differ per line so the chart does not rely on colour alone
const STYLE = [
  { c: '#1558c0', d: '' }, { c: '#0b8f83', d: '' }, { c: '#b3261e', d: '' },
  { c: '#7a4cc2', d: '7 4' }, { c: '#c46a00', d: '7 4' },
];

/** Line chart: utilisation (%) of every monitored link over the replay steps, with the 70/90 thresholds. */
export function UtilChart({ links, series, steps, current, warn, crit }: Props) {
  const peak = Math.max(crit + 10, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)));
  const ymax = Math.ceil(peak / 20) * 20;
  const x = (i: number) => L + (steps.length === 1 ? 0 : (i / (steps.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / ymax) * (H - T - B);
  const label = `링크별 이용률 추이. ${series.map((s) => `${links.find((l) => l.id === s.id)?.label ?? s.id} 최대 ${Math.max(0, ...s.values.filter((v): v is number => v !== null))}%`).join(', ')}`;
  return (
    <figure className="chart" data-testid="util-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <rect x={x(current) - 14} y={T} width={28} height={H - T - B} fill="#1558c0" opacity="0.10" rx="6" />
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const v = Math.round(ymax * f);
          return <g key={f}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#c3d6f0" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#3a4f6f">{v}%</text></g>;
        })}
        {[[warn, '#c46a00'], [crit, '#b3261e']].map(([v, c]) => (
          <g key={String(v)}><line x1={L} x2={W - R} y1={y(Number(v))} y2={y(Number(v))} stroke={String(c)} strokeDasharray="3 4" strokeWidth="2" /><text x={W - R} y={y(Number(v)) - 4} textAnchor="end" fontSize="12" fontWeight="700" fill={String(c)}>{String(v)}%</text></g>
        ))}
        {steps.map((s, i) => <text key={s} x={x(i)} y={H - 16} textAnchor="middle" fontSize="13" fontWeight={i === current ? 800 : 500} fill={i === current ? '#1558c0' : '#3a4f6f'}>{s}</text>)}
        {series.map((s, k) => {
          const st = STYLE[k % STYLE.length];
          const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)] as const));
          const path = pts.reduce((acc, p, i) => (p ? `${acc}${acc && pts[i - 1] ? 'L' : 'M'}${p[0]} ${p[1]}` : acc), '');
          return (
            <g key={s.id}>
              <path d={path} fill="none" stroke={st.c} strokeWidth="3" strokeDasharray={st.d} strokeLinejoin="round" strokeLinecap="round" />
              {pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={i === current ? 5 : 3} fill={st.c} />)}
            </g>
          );
        })}
      </svg>
      <ul className="legend-chips" aria-label="범례">
        {series.map((s, k) => {
          const st = STYLE[k % STYLE.length];
          return <li key={s.id}><svg width="26" height="10" aria-hidden="true"><line x1="0" x2="26" y1="5" y2="5" stroke={st.c} strokeWidth="3" strokeDasharray={st.d} /></svg>{links.find((l) => l.id === s.id)?.label ?? s.id}</li>;
        })}
      </ul>
    </figure>
  );
}
