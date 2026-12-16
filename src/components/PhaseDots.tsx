import type { Evidence, ProbeResult } from '../../harness/types';

function stat(ps: ProbeResult[]) {
  const total = ps.length;
  const pass = ps.filter((p) => p.passed === true).length;
  return { total, pass, fail: ps.filter((p) => p.passed === false).length };
}

// Visual summary of a real run: baseline should be all-pass, fault should show failures (the symptom), recovered all-pass again.
export function PhaseDots({ ev }: { ev: Evidence | null }) {
  if (ev === null) {
    return (
      <div className="dots" aria-label="실행 전">
        <span className="ph"><i className="dot idle" aria-hidden="true" />정상</span>
        <span className="ph"><i className="dot idle" aria-hidden="true" />장애</span>
        <span className="ph"><i className="dot idle" aria-hidden="true" />복구</span>
      </div>
    );
  }
  const b = stat(ev.phases.baseline);
  const f = stat(ev.phases.fault);
  const r = stat(ev.phases.recovered);
  return (
    <div className="dots" aria-label="단계별 결과">
      <span className="ph"><i className={`dot ${b.fail === 0 ? 'ok' : 'bad'}`} aria-hidden="true" />정상 {b.pass}/{b.total}</span>
      <span className="ph"><i className={`dot ${f.fail > 0 ? 'bad' : 'ok'}`} aria-hidden="true" />장애 증상 {f.fail}건</span>
      <span className="ph"><i className={`dot ${r.fail === 0 ? 'ok' : 'bad'}`} aria-hidden="true" />복구 {r.pass}/{r.total}</span>
    </div>
  );
}
