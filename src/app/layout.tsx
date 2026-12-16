import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';

export const metadata = {
  title: { default: '3개 거점 가상망 랩', template: '%s · 3개 거점 가상망 랩' },
  description: '본사·지사 2곳 가상 네트워크(VLAN, OSPF, NAT, ACL, IPsec)와 장애 5건 분석·관제 포털',
};

const NAV = [
  ['/', '개요'],
  ['/topology', '구성도'],
  ['/ip-plan', 'IP 계획'],
  ['/devices', '장비·설정'],
  ['/scenarios', '장애 시나리오'],
  ['/monitor', '관제'],
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <a className="skip" href="#main">본문으로 건너뛰기</a>
        <header className="site">
          <div className="site-inner">
            <Link className="brand" href="/"><img src="/images/logo.svg" alt="" aria-hidden="true" width={44} height={44} /><span>3개 거점 가상망 랩<small>containerlab · FRR · strongSwan · nftables</small></span></Link>
            <nav aria-label="주 메뉴">
              <ul>{NAV.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site">읽기 전용 정적 포털입니다. 설정 파일과 실행 증거는 저장소의 lab/, scenarios/, evidence/, monitor-evidence/에서 빌드 시점에 읽습니다.</footer>
      </body>
    </html>
  );
}
