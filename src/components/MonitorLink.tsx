import Link from 'next/link';
import type { MonitorSummary } from '@/lib/summary';

/** Card on a fault page pointing at the monitor scenario that watched the same failure. */
export function MonitorLink({ monitorId, title, sum }: { monitorId: string; title: string; sum: MonitorSummary | null }) {
  return (
    <aside className="monlink" data-testid="monitor-link" aria-label="관제에서 보기">
      <b>📡 관제에서는?</b>
      <span className="mlt">{title}</span>
      {sum ? (
        <span className="mls">
          <span className={`badge ${sum.fired > 0 ? 'ok' : 'bad'}`} data-mark={sum.fired > 0 ? '✓' : '✗'}>알림 {sum.fired}건 발생</span>
          <span className={`badge ${sum.clearedOk ? 'ok' : 'bad'}`} data-mark={sum.clearedOk ? '✓' : '✗'}>{sum.clearedOk ? '해제됨' : '해제 안 됨'}</span>
        </span>
      ) : <span className="badge idle" data-mark="○">미실행</span>}
      <Link className="cta alt" href={`/monitor#${monitorId}`}>{monitorId} 대시보드 보기 →</Link>
    </aside>
  );
}
