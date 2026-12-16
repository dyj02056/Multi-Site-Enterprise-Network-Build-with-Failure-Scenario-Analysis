import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getScenario } from '@/lib/scenario-fs';
import { loadScenarios } from '@/lib/scenario-fs';
import { loadEvidence } from '@/lib/content';
import { CAVEAT, staticLine } from '@/lib/copy';
import { RunBadge } from '@/components/StatusBadge';
import { EvidenceView, NotRun } from '@/components/EvidenceView';

export const dynamicParams = false;
export const generateStaticParams = () => loadScenarios().map((s) => ({ id: s.id }));

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P) {
  const s = getScenario((await params).id);
  return { title: s?.title ?? '시나리오' };
}

export default async function ScenarioPage({ params }: P) {
  const { id } = await params;
  const s = getScenario(id);
  if (!s) notFound();
  const ev = loadEvidence(s.id);
  return (
    <>
      <p><Link href="/scenarios">← 장애 시나리오</Link></p>
      <h1>{s.title}</h1>
      <p><RunBadge ran={ev !== null} /> <span data-testid="static-line">{staticLine(s.staticFault?.expectCheck ?? null)}</span></p>
      <p className="lede">{s.summary}</p>
      <p className="notice warn" data-testid="caveat">주의: {CAVEAT}.</p>

      <h2>진단 명령</h2>
      <div className="scroll" tabIndex={0} role="region" aria-label="진단 명령 표">
        <table>
          <thead><tr><th scope="col">프로브</th><th scope="col">노드</th><th scope="col">명령</th><th scope="col">정상 기대</th></tr></thead>
          <tbody>
            {s.probes.map((p) => (
              <tr key={p.name}>
                <td>{p.name}</td>
                <td className="mono">{p.node}</td>
                <td className="mono">{p.cmd}</td>
                <td className="mono">{p.expectContains ? `포함: ${p.expectContains}` : p.expectNotContains ? `미포함: ${p.expectNotContains}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>단계별 실행 결과</h2>
      {ev ? <EvidenceView ev={ev} /> : <NotRun id={s.id} />}

      <h2>근본 원인</h2>
      <p>{s.rootCause}</p>
      <h2>복구</h2>
      <p>{s.fix}</p>
      <h2>재발 방지</h2>
      <p>{s.prevention}</p>
    </>
  );
}
