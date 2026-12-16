import Link from 'next/link';
import { loadScenarios } from '@/lib/scenario-fs';
import { loadEvidence, getDevices } from '@/lib/content';
import { CAVEAT } from '@/lib/copy';
import { RunBadge } from '@/components/StatusBadge';

export default function Home() {
  const scenarios = loadScenarios();
  const rows = scenarios.map((s) => ({ s, ran: loadEvidence(s.id) !== null }));
  const ranCount = rows.filter((r) => r.ran).length;
  return (
    <>
      <h1>3개 거점 가상망 구축과 장애 분석</h1>
      <p className="lede">본사와 지사 2곳을 VLAN, OSPF, NAT, ACL, IPsec으로 연결한 가상망을 컨테이너로 구동하고, 장애 {scenarios.length}건을 일부러 일으켜 원인과 복구를 기록합니다.</p>
      <p>장비 {getDevices().length}대, 거점 3곳. 설정 파일과 시나리오 정의가 단일 원본이며 정적 검증기, 실행 하네스, 이 포털이 같은 원본을 읽습니다.</p>

      <h2>장애 실행 현황 ({ranCount}/{scenarios.length} 실행됨)</h2>
      <ul className="grid">
        {rows.map(({ s, ran }) => (
          <li key={s.id} className="card" data-testid="scenario-card">
            <Link className="stretch" href={`/scenarios/${s.id}`}>
              <h3>{s.title}</h3>
            </Link>
            <RunBadge ran={ran} />
          </li>
        ))}
      </ul>
      {ranCount < scenarios.length && (
        <p className="notice">“미실행”은 실제 랩에서 아직 돌리지 않았다는 뜻입니다. 실행하지 않은 시나리오의 출력은 만들어 보여주지 않습니다. 생성: <code>make scenarios</code></p>
      )}
      <p className="notice warn" data-testid="caveat">주의: {CAVEAT}.</p>

      <h2>둘러보기</h2>
      <ul>
        <li><Link href="/topology">구성도</Link>: 거점, VLAN, WAN, 터널 구조</li>
        <li><Link href="/ip-plan">IP 계획</Link>: 서브넷과 장비별 인터페이스</li>
        <li><Link href="/devices">장비·설정</Link>: 14대 설정 파일 열람과 다운로드</li>
        <li><Link href="/scenarios">장애 시나리오</Link>: 증상, 단계별 출력, 근본 원인, 재발 방지</li>
      </ul>
    </>
  );
}
