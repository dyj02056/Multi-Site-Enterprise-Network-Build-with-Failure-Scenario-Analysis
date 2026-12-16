import Link from 'next/link';
import type { FaultSummary, MonitorSummary } from '@/lib/summary';

export interface FaultRow { id: string; title: string; sum: FaultSummary | null }
export interface MonitorRow { id: string; title: string; sum: MonitorSummary | null }

function Cell({ ok, text, label }: { ok: boolean | null; text: string; label: string }) {
  const cls = ok === null ? 'idle' : ok ? 'ok' : 'bad';
  const mark = ok === null ? '–' : ok ? '✓' : '✗';
  return <td><span className={`mcell ${cls}`} role="img" aria-label={`${label}: ${ok === null ? '미실행' : text}`}><i aria-hidden="true">{mark}</i>{text}</span></td>;
}

/** Result matrix: one row per scenario, three cells (before / during / after). Numbers come from real evidence. */
export function ResultMatrix({ faults, monitors }: { faults: FaultRow[]; monitors?: MonitorRow[] }) {
  return (
    <div className="scroll matrix" tabIndex={0} role="region" aria-label="시나리오별 실행 결과 표">
      <table>
        <thead>
          <tr><th scope="col">시나리오</th><th scope="col">정상</th><th scope="col">장애·알림</th><th scope="col">복구·해제</th></tr>
        </thead>
        <tbody>
          <tr className="grp"><th colSpan={4} scope="colgroup">장애 재현 (정상 → 증상 → 복구)</th></tr>
          {faults.map(({ id, title, sum }) => (
            <tr key={id} data-testid="matrix-row">
              <th scope="row"><Link href={`/scenarios/${id}`}>{id}</Link> <span className="short">{title.replace(/^F\d\s*/, '')}</span></th>
              {sum ? (
                <>
                  <Cell ok={sum.baseline.pass === sum.baseline.total} text={`${sum.baseline.pass}/${sum.baseline.total}`} label="정상 단계 통과" />
                  <Cell ok={sum.symptoms > 0} text={`증상 ${sum.symptoms}`} label="장애 단계 관찰된 증상" />
                  <Cell ok={sum.recovered.pass === sum.recovered.total} text={`${sum.recovered.pass}/${sum.recovered.total}`} label="복구 단계 통과" />
                </>
              ) : (<><Cell ok={null} text="미실행" label="정상" /><Cell ok={null} text="미실행" label="장애" /><Cell ok={null} text="미실행" label="복구" /></>)}
            </tr>
          ))}
          {monitors && monitors.length > 0 && <tr className="grp"><th colSpan={4} scope="colgroup">관제 (정상 → 알림 발생 → 해제)</th></tr>}
          {monitors?.map(({ id, title, sum }) => (
            <tr key={id} data-testid="matrix-row">
              <th scope="row"><Link href={`/monitor#${id}`}>{id}</Link> <span className="short">{title.replace(/^M\d\s*/, '')}</span></th>
              {sum ? (
                <>
                  <Cell ok={sum.baselineClean} text="알림 없음" label="정상 단계" />
                  <Cell ok={sum.fired > 0} text={`알림 ${sum.fired}건`} label="장애 단계 발생한 알림" />
                  <Cell ok={sum.clearedOk} text="해제" label="복구 후" />
                </>
              ) : (<><Cell ok={null} text="미실행" label="정상" /><Cell ok={null} text="미실행" label="알림" /><Cell ok={null} text="미실행" label="해제" /></>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
