import Link from 'next/link';
import { loadScenarios } from '@/lib/scenario-fs';
import { loadEvidence, getDevices } from '@/lib/content';
import { CAVEAT } from '@/lib/copy';
import { RunBadge } from '@/components/StatusBadge';
import { PhaseDots } from '@/components/PhaseDots';

export default function Home() {
  const scenarios = loadScenarios();
  const rows = scenarios.map((s) => ({ s, ev: loadEvidence(s.id) }));
  const ranCount = rows.filter((r) => r.ev !== null).length;
  return (
    <>
      <section className="hero" aria-labelledby="top">
        <h1 id="top">3개 거점 가상망 구축과 장애 분석</h1>
        <p className="lede">본사와 지사 2곳을 인터넷으로 잇고 암호화 터널로 보호한 가상 회사망을 직접 만들었습니다. 그리고 일부러 장애 {scenarios.length}가지를 일으켜, 무엇이 왜 망가지고 어떻게 고치는지 실제 실행 결과로 보여줍니다.</p>
        <p>
          <Link className="cta" href="/scenarios">장애 분석 결과 보기</Link>
          <Link className="cta alt" href="/topology">구성도 보기</Link>
        </p>
        <img className="hero-img" src="/images/hero.svg" alt="본사와 지사 2곳이 인터넷을 거쳐 IPsec 암호화 터널로 연결된 구성 그림" width={1200} height={490} />
      </section>

      <ul className="stats" aria-label="프로젝트 규모">
        <li className="stat"><b>3곳</b><span>거점 (본사 1 + 지사 2)</span></li>
        <li className="stat"><b>{getDevices().length}대</b><span>가상 장비 (라우터·스위치·PC)</span></li>
        <li className="stat"><b>{scenarios.length}건</b><span>일부러 일으킨 장애</span></li>
        <li className="stat"><b>{ranCount}/{scenarios.length}</b><span>실제 실행 완료</span></li>
      </ul>

      <h2>왜 만들었나요?</h2>
      <p>회사 네트워크는 평소에는 잘 보이지 않다가 장애가 나면 한꺼번에 문제가 드러납니다. 이 프로젝트는 <strong>실제 장비 없이 컴퓨터 안에서 회사망을 통째로 재현</strong>하고, 장애를 일부러 일으켜 <strong>증상 → 원인 → 복구 → 재발 방지</strong>를 연습하고 기록하기 위해 만들었습니다.</p>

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
      <p>각 카드는 같은 검사를 <strong>정상 → 장애 → 복구</strong> 세 번 돌린 실제 결과입니다. 장애 단계에서 증상이 관찰되고, 복구 후 다시 정상이면 의도대로 재현된 것입니다.</p>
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
      </ul>
    </>
  );
}
