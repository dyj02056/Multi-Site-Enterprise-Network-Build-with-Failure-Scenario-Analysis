export function PassBadge({ passed }: { passed: boolean | null }) {
  if (passed === true) return <span className="badge ok" data-mark="✓">충족</span>;
  if (passed === false) return <span className="badge bad" data-mark="✗">미충족</span>;
  return <span className="badge idle" data-mark="–">기대값 없음</span>;
}

export function RunBadge({ ran }: { ran: boolean }) {
  return ran ? (
    <span className="badge ok" data-mark="●" data-testid="run-badge">실행됨</span>
  ) : (
    <span className="badge idle" data-mark="○" data-testid="run-badge">미실행</span>
  );
}
