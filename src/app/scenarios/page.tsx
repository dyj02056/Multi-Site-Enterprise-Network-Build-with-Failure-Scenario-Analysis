import Link from 'next/link';
import { loadScenarios } from '@/lib/scenario-fs';
import { loadEvidence } from '@/lib/content';
import { CAVEAT, staticLine } from '@/lib/copy';
import { RunBadge } from '@/components/StatusBadge';
import { PhaseDots } from '@/components/PhaseDots';

export const metadata = { title: '장애 시나리오' };

export default function Scenarios() {
  return (
    <>
      <h1>장애 시나리오</h1>
      <p className="lede">링크 다운과 설정 오류 5건. 각 시나리오는 정상, 장애, 복구 세 단계의 실제 명령 출력으로 증상을 확인합니다.</p>
      <figure className="figure"><img src="/images/faults.svg" alt="장애 5가지: 링크 다운, OSPF 타이머 불일치, IPsec 키 불일치, ACL 순서 오류, NAT 예외 누락" width={1200} height={330} /></figure>
      <p className="notice warn">주의: {CAVEAT}.</p>
      <ul className="grid">
        {loadScenarios().map((s) => (
          <li key={s.id} className="card" data-testid="scenario-card">
            <Link className="stretch" href={`/scenarios/${s.id}`}><h3>{s.title}</h3></Link>
            <p>{staticLine(s.staticFault?.expectCheck ?? null)}</p>
            <RunBadge ran={loadEvidence(s.id) !== null} />
            <PhaseDots ev={loadEvidence(s.id)} />
          </li>
        ))}
      </ul>
    </>
  );
}
