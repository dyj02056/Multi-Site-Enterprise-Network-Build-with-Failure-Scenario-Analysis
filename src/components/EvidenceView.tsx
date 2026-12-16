import type { Evidence, ProbeResult } from '../../harness/types';
import { PassBadge } from './StatusBadge';

const PHASES = [
  ['baseline', '1. 정상 기준선 (baseline)'],
  ['fault', '2. 장애 주입 후 (fault)'],
  ['recovered', '3. 복구 후 (recovered)'],
] as const;

function Probe({ p }: { p: ProbeResult }) {
  return (
    <div className="probe" data-testid="probe">
      <header>
        <h4>{p.name}</h4>
        <PassBadge passed={p.passed} />
        <span className="mono">노드 {p.node}</span>
        {p.code !== null && <span className="mono">종료 코드 {p.code}</span>}
      </header>
      <div className="cmd">$ {p.cmd}</div>
      {p.error && <p><strong>실행 오류:</strong> <code>{p.error}</code></p>}
      <pre tabIndex={0} aria-label={`${p.name} 출력`}>{p.output === '' ? '(출력 없음)' : p.output}</pre>
      {p.truncated && <p className="notice warn">출력이 길어 20,000자에서 잘렸습니다 (truncated).</p>}
    </div>
  );
}

export function EvidenceView({ ev }: { ev: Evidence }) {
  return (
    <div data-testid="evidence">
      <dl className="meta">
        <div><dt>실행 환경</dt><dd className="mono">{ev.env}</dd></div>
        <div><dt>실행 시각</dt><dd className="mono">{ev.ranAt}</dd></div>
        <div><dt>장애 주입</dt><dd>{ev.injectOk ? '성공' : '실패'}</dd></div>
        <div><dt>복구</dt><dd>{ev.recoverOk ? '성공' : '실패'}</dd></div>
      </dl>
      <p className="notice">같은 프로브를 세 단계에서 실행합니다. 기대 조건은 정상 상태 기준이므로 장애 단계에서 “미충족”이 나오는 것이 의도한 증상입니다.</p>
      {PHASES.map(([key, label]) => (
        <section key={key} className="phase" aria-labelledby={`ph-${key}`}>
          <h3 id={`ph-${key}`}>{label}</h3>
          {ev.phases[key].map((p, i) => <Probe key={`${p.name}-${i}`} p={p} />)}
        </section>
      ))}
    </div>
  );
}

export function NotRun({ id }: { id: string }) {
  return (
    <div className="empty" data-testid="not-run" role="status">
      <h3>미실행</h3>
      <p>이 시나리오는 아직 실제 랩에서 실행되지 않았습니다. 그래서 명령 출력은 표시하지 않습니다. 예상 출력을 실제 결과처럼 보이지 않게 하려는 의도적인 선택입니다.</p>
      <p>컨테이너 랩이 떠 있는 환경(Codespaces 등)에서 아래 명령으로 증거를 생성하세요.</p>
      <pre tabIndex={0}>{`make scenarios\n# 또는 이 시나리오만\nnpm run scenarios -- ${id}`}</pre>
    </div>
  );
}
