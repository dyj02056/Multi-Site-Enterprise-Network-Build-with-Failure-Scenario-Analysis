import Link from 'next/link';
import { loadScenarios } from '@/lib/scenario-fs';
import { loadEvidence, getDevices } from '@/lib/content';
import { CAVEAT } from '@/lib/copy';
import { RunBadge } from '@/components/StatusBadge';
import { PhaseDots } from '@/components/PhaseDots';
import { ResultMatrix } from '@/components/ResultMatrix';
import { loadMonitorConfig, loadMonitorEvidence, loadMonitorScenarios } from '@/lib/monitor-fs';
import { faultSummary, monitorSummary } from '@/lib/summary';

export default function Home() {
  const scenarios = loadScenarios();
  const rows = scenarios.map((s) => ({ s, ev: loadEvidence(s.id) }));
  const ranCount = rows.filter((r) => r.ev !== null).length;
  const mdir = process.env.MONITOR_EVIDENCE_DIR; // E2E only (simulated fixtures); production reads monitor-evidence/
  const mrows = loadMonitorScenarios().map((m) => ({ id: m.id, title: m.title, sum: monitorSummary(loadMonitorEvidence(m.id, mdir)) }));
  const mRan = mrows.filter((m) => m.sum).length;
  const alertsFired = mrows.reduce((n, m) => n + (m.sum?.fired ?? 0), 0);
  const linkCount = loadMonitorConfig().links.length;
  return (
    <>
      <section className="hero" aria-labelledby="top">
        <h1 id="top">3개 거점 가상망 구축과 장애 분석</h1>
        <p className="lede">가상 회사망을 만들고, 장애 {scenarios.length}가지를 일으키고, 관제로 잡아냈습니다. 모두 실제 실행 결과입니다.</p>
        <p>
          <Link className="cta" href="/scenarios">장애 분석</Link>
          <Link className="cta" href="/monitor">관제 대시보드</Link>
          <Link className="cta alt" href="/topology">구성도</Link>
        </p>
        <img className="hero-img" src="/images/hero.svg" alt="본사와 지사 2곳이 인터넷을 거쳐 IPsec 암호화 터널로 연결된 구성 그림" width={1200} height={490} />
      </section>

      <ul className="stats" aria-label="프로젝트 규모">
        <li className="stat"><b>3곳</b><span>거점 (본사 1 + 지사 2)</span></li>
        <li className="stat"><b>{getDevices().length}대</b><span>가상 장비 (라우터·스위치·PC)</span></li>
        <li className="stat"><b>{scenarios.length}건</b><span>일부러 일으킨 장애</span></li>
        <li className="stat"><b>{ranCount}/{scenarios.length}</b><span>장애 실행 완료</span></li>
        <li className="stat"><b>{mRan}/{mrows.length}</b><span>관제 실행 완료</span></li>
      </ul>

      <h2>실행 결과 한눈에</h2>
      <ResultMatrix
        faults={rows.map(({ s, ev }) => ({ id: s.id, title: s.title, sum: faultSummary(ev) }))}
        monitors={mrows}
      />

      <h2>관제 요약</h2>
      <ul className="stats" aria-label="관제 규모">
        <li className="stat"><b>{linkCount}곳</b><span>감시 회선 (WAN 3 + 터널 2)</span></li>
        <li className="stat"><b>{alertsFired}건</b><span>발생한 알림 (M1~M3)</span></li>
        <li className="stat"><b>70 · 90%</b><span>이용률 경고 · 위험</span></li>
      </ul>
      <figure className="figure">
        <img src="/images/monitor.svg" alt="관제 구성도: 라우터의 SNMP 카운터와 NetFlow가 수집기로 모이고, 임계치 JSON으로 알림을 판정해 증거 파일로 저장하며, 포털의 관제 화면이 이를 재생한다" width={1200} height={380} />
      </figure>
      <p><Link className="cta" href="/monitor">관제 대시보드 열기 →</Link></p>

      <h2>왜 만들었나요?</h2>
      <p>장비 없이 회사망을 통째로 재현해 <strong>증상 → 원인 → 복구 → 재발 방지</strong>를 연습하고 기록합니다.</p>

      <h2>어떤 기술을 썼나요?</h2>
      <figure className="figure">
        <img src="/images/features.svg" alt="사용한 기술 5가지: VLAN은 망 분리, OSPF는 자동 경로 찾기, NAT는 주소 변환, ACL은 접근 통제, IPsec은 암호화 터널" width={1200} height={300} />
      </figure>

      <h2>이렇게 진행했습니다</h2>
      <figure className="figure">
        <img src="/images/flow.svg" alt="진행 순서: 설정 작성, 자동 검증, 가상망 실행, 장애 주입, 결과 포털" width={1200} height={230} />
      </figure>

      <h2>일부러 일으킨 장애 {scenarios.length}가지</h2>
      <figure className="figure">
        <img src="/images/faults.svg" alt="장애 5가지: 링크 다운, OSPF 타이머 불일치, IPsec 키 불일치, ACL 순서 오류, NAT 예외 누락" width={1200} height={330} />
      </figure>

      <h2>장애 실행 결과 ({ranCount}/{scenarios.length} 실행됨)</h2>
      <ul className="grid">
        {rows.map(({ s, ev }) => (
          <li key={s.id} className="card" data-testid="scenario-card">
            <Link className="stretch" href={`/scenarios/${s.id}`}>
              <h3>{s.title}</h3>
            </Link>
            <RunBadge ran={ev !== null} />
            <PhaseDots ev={ev} />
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
        <li><Link href="/monitor">관제</Link>: 회선 상태, 트래픽 상위 N, 알림, 이용률 추이</li>
      </ul>
    </>
  );
}
