'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Alert, LinkDef, LinkSample, MonitorEvidence, Severity } from '@/lib/monitor';
import { alertTimeline, stepShort, utilSeries } from '@/lib/summary';
import { AlertTimeline } from './AlertTimeline';
import { UtilChart } from './UtilChart';

export interface ScenarioInfo {
  id: string;
  title: string;
  summary: string;
  rootCause: string;
  fix: string;
  prevention: string;
  /** fault scenario that this one watches (F1 <-> M1, F3 <-> M3) */
  faultId?: string;
}
export interface DashboardProps {
  scenarios: ScenarioInfo[];
  evidence: Record<string, MonitorEvidence | null>;
  links: LinkDef[];
  rules: { id: string; title: string; severity: Severity }[];
  topN: number;
  capacityMbps: number;
  warn: number;
  crit: number;
}

const SITES: [LinkDef['site'], string][] = [['hq', '본사'], ['br1', '지사1'], ['br2', '지사2']];
const STATE_TEXT: Record<Alert['state'], string> = { pending: '대기 중', firing: '발생 중', cleared: '해제됨' };
const SEV_TEXT: Record<Severity, string> = { warning: '경고', critical: '위험' };

export const fmtBytes = (b: number): string =>
  b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b >= 1e3 ? `${(b / 1e3).toFixed(1)} KB` : `${b} B`;

function LinkCard({ def, s, alerts }: { def: LinkDef; s: LinkSample | undefined; alerts: Alert[] }) {
  const hot = alerts.some((a) => a.link === def.id && a.state === 'firing');
  const upBadge =
    s?.up === true ? <span className="badge ok" data-mark="✓">정상</span>
    : s?.up === false ? <span className="badge bad" data-mark="✗">다운</span>
    : <span className="badge idle" data-mark="–">알 수 없음</span>;
  const util = s?.utilPct ?? null;
  return (
    <li className={`link-card${hot ? ' hot' : ''}`} data-testid="link-card" data-link={def.id}>
      <div className="link-head"><strong>{def.label}</strong>{upBadge}</div>
      <div className="util" aria-label={`이용률 ${util === null ? '측정값 없음' : `${util}%`}`}>
        <div className="util-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, util ?? 0)}%` }} /></div>
        <span className="mono">{util === null ? '이용률 –' : `이용률 ${util}%`}</span>
      </div>
      {def.kind === 'tunnel' && (
        <div className="sa">
          IPsec SA{' '}
          {s?.sa === true ? <span className="badge ok" data-mark="✓">있음</span> : s?.sa === false ? <span className="badge bad" data-mark="✗">없음</span> : <span className="badge idle" data-mark="–">알 수 없음</span>}
        </div>
      )}
    </li>
  );
}

export function MonitorDashboard(p: DashboardProps) {
  const [sid, setSid] = useState(p.scenarios[0]?.id ?? '');
  const [idx, setIdx] = useState(0);
  // deep link: /monitor#M2 opens that scenario (set after mount so server and client markup match)
  useEffect(() => {
    const apply = () => {
      const h = window.location.hash.slice(1);
      if (p.scenarios.some((x) => x.id === h)) { setSid(h); setIdx(0); }
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [p.scenarios]);
  const sc = p.scenarios.find((s) => s.id === sid);
  const ev = p.evidence[sid] ?? null;
  const steps = ev?.steps ?? [];
  const step = steps[Math.min(idx, Math.max(0, steps.length - 1))];
  const linkName = (id: string) => p.links.find((l) => l.id === id)?.label ?? id;
  const ruleOf = (id: string) => p.rules.find((r) => r.id === id);
  const alerts = step?.alerts ?? [];
  const maxBytes = Math.max(1, ...(step?.topTalkers ?? []).map((t) => t.bytes));
  const passed = ev ? ev.checks.filter((c) => c.passed).length : 0;

  return (
    <div className="monitor" data-testid="monitor">
      <div role="group" aria-label="시나리오 선택" className="tabs">
        {p.scenarios.map((s) => (
          <button key={s.id} type="button" aria-pressed={s.id === sid} onClick={() => { setSid(s.id); setIdx(0); window.history.replaceState(null, '', `#${s.id}`); }}>{s.title}</button>
        ))}
      </div>

      {sc && (
        <details className="desc">
          <summary>{sc.title} 설명{sc.faultId && <> · 같은 장애: <Link href={`/scenarios/${sc.faultId}`}>{sc.faultId}</Link></>}</summary>
          <p>{sc.summary}</p>
        </details>
      )}

      {!ev && (
        <p className="notice warn" data-testid="not-run">
          미실행: 이 시나리오는 아직 실제 랩에서 실행되지 않아 수집된 값이 없습니다. 값을 만들어 보여주지 않습니다. 실행 방법은 README의 &quot;관제 실행&quot;을 보세요.
        </p>
      )}

      {ev && (
        <div className="stepper">
          <label htmlFor="step-range">단계 재생: <strong data-testid="step-label">{step ? `${idx + 1}/${steps.length} ${step.label}` : '-'}</strong></label>
          <input id="step-range" type="range" min={0} max={Math.max(0, steps.length - 1)} step={1} value={Math.min(idx, steps.length - 1)}
            aria-valuetext={step ? step.label : ''} onChange={(e) => setIdx(Number(e.target.value))} />
          <ol className="step-names" aria-hidden="true">{steps.map((s, i) => <li key={s.phase} className={i === idx ? 'on' : ''}>{s.label}</li>)}</ol>
        </div>
      )}

      {ev && (
        <div className="trend">
          <section aria-labelledby="h-trend" className="panel">
            <h2 id="h-trend">이용률 추이</h2>
            <UtilChart links={p.links} series={p.links.map((l) => ({ id: l.id, values: utilSeries(ev, l.id) }))}
              steps={steps.map((x) => stepShort(x.phase))} current={Math.min(idx, steps.length - 1)} warn={p.warn} crit={p.crit} />
          </section>
          <section aria-labelledby="h-tl" className="panel">
            <h2 id="h-tl">알림 타임라인</h2>
            <AlertTimeline rows={alertTimeline(ev)} steps={steps.map((x) => stepShort(x.phase))} current={Math.min(idx, steps.length - 1)} links={p.links} rules={p.rules} />
          </section>
        </div>
      )}

      <div className="mon-grid">
        <section aria-labelledby="h-links" className="panel links-panel">
          <h2 id="h-links">회선 상태</h2>
          <div className="sites">
            {SITES.map(([site, name]) => (
              <div key={site} className="site-col">
                <h3>{name}</h3>
                <ul className="link-list">
                  {p.links.filter((l) => l.site === site).map((l) => (
                    <LinkCard key={l.id} def={l} s={step?.links.find((x) => x.id === l.id)} alerts={alerts} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="h-top" className="panel top-panel">
          <h2 id="h-top">트래픽 상위 {p.topN}</h2>
          {!step ? <p className="muted" data-testid="top-empty">미실행</p>
            : step.topTalkers.length === 0 ? <p className="muted" data-testid="top-empty">이 단계에서 수집된 플로우가 없습니다.</p>
            : (
              <ol className="bars" data-testid="top-list">
                {step.topTalkers.map((t, i) => (
                  <li key={t.ip}>
                    <span className="rank">{i + 1}</span><span className="mono ip">{t.ip}</span>
                    <span className="bar" aria-hidden="true"><i style={{ width: `${Math.max(2, (t.bytes / maxBytes) * 100)}%` }} /></span>
                    <span className="mono val">{fmtBytes(t.bytes)}</span>
                  </li>
                ))}
              </ol>
            )}
          <p className="muted small">송신 IP · NetFlow v9</p>
        </section>

        <section aria-labelledby="h-alerts" className="panel alerts-panel">
          <h2 id="h-alerts">알림</h2>
          {!step ? <p className="muted" data-testid="alerts-empty">미실행</p>
            : alerts.length === 0 ? <p className="muted" data-testid="alerts-empty">이 단계에는 알림이 없습니다.</p>
            : (
              <ul className="alert-list" data-testid="alert-list">
                {alerts.map((a) => (
                  <li key={`${a.rule}|${a.link}`} className={`alert ${a.state}`}>
                    <span className={`badge ${a.severity === 'critical' ? 'bad' : 'idle'}`} data-mark={a.severity === 'critical' ? '✗' : '!'}>{SEV_TEXT[a.severity]}</span>
                    <strong>{ruleOf(a.rule)?.title ?? a.rule}</strong> · {linkName(a.link)} · <em>{STATE_TEXT[a.state]}</em>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>

      {ev && (
        <section aria-labelledby="h-checks" className="panel">
          <h2 id="h-checks">판정 {passed}/{ev.checks.length}</h2>
          <ul className="checks">
            {ev.checks.map((c) => (
              <li key={c.name}><span className={`badge ${c.passed ? 'ok' : 'bad'}`} data-mark={c.passed ? '✓' : '✗'}>{c.passed ? '충족' : '미충족'}</span> {c.name}</li>
            ))}
          </ul>
          <p className="meta"><span>실행: {ev.ranAt}</span><span>환경: {ev.env}</span><span>회선 용량 {p.capacityMbps} Mbps</span></p>
        </section>
      )}

      {sc && (
        <details className="panel why-box">
          <summary>원인 · 조치 · 예방</summary>
          <dl className="why"><dt>원인</dt><dd>{sc.rootCause}</dd><dt>조치</dt><dd>{sc.fix}</dd><dt>예방</dt><dd>{sc.prevention}</dd></dl>
        </details>
      )}
    </div>
  );
}
