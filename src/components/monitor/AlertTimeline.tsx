import type { AlertState, LinkDef } from '@/lib/monitor';
import type { TimelineRow } from '@/lib/summary';

const MARK: Record<AlertState, { t: string; m: string }> = {
  pending: { t: '대기', m: '…' },
  firing: { t: '발생', m: '!' },
  cleared: { t: '해제', m: '✓' },
};

/** Gantt-like strip: one row per alert, one column per replay step. */
export function AlertTimeline({ rows, steps, current, links, rules }: {
  rows: TimelineRow[]; steps: string[]; current: number; links: LinkDef[]; rules: { id: string; title: string }[];
}) {
  if (rows.length === 0) return <p className="muted" data-testid="timeline-empty">이 시나리오에서는 알림이 없었습니다.</p>;
  return (
    <div className="scroll timeline" tabIndex={0} role="region" aria-label="알림 단계별 표">
      <table>
        <thead><tr><th scope="col">알림</th>{steps.map((s, i) => <th key={s} scope="col" className={i === current ? 'on' : ''}>{s}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{rules.find((x) => x.id === r.rule)?.title ?? r.rule}<small>{links.find((l) => l.id === r.link)?.label ?? r.link}</small></th>
              {r.states.map((st, i) => (
                <td key={i} className={i === current ? 'on' : ''}>
                  {st ? <span className={`tl ${st}`} role="img" aria-label={MARK[st].t}><i aria-hidden="true">{MARK[st].m}</i>{MARK[st].t}</span> : <span className="tl none" aria-label="없음">·</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
