// Pure monitoring logic shared by the portal, the harness and the unit tests.
// No Node-only imports: the portal bundles this file.

export type Metric = 'up' | 'utilPct' | 'errPct' | 'sa';
export type Op = '>=' | '<=' | '==' | '>' | '<';
export type Severity = 'warning' | 'critical';
export type LinkKind = 'wan' | 'tunnel';
export type Site = 'hq' | 'br1' | 'br2';

export interface LinkDef {
  id: string;
  label: string;
  site: Site;
  kind: LinkKind;
  node: string;
  ifName: string;
  saChild?: string;
}
export interface MonitorConfig {
  collector: { ip: string; port: number };
  snmp: { version: string; community: string; port: number };
  capacityBps: number;
  intervalSec: number;
  flowWaitSec: number;
  topN: number;
  links: LinkDef[];
}
export interface Rule {
  id: string;
  title: string;
  metric: Metric;
  op: Op;
  value: number;
  severity: Severity;
  appliesTo?: LinkKind;
}
export interface Thresholds {
  forSamples: number;
  rules: Rule[];
}

/** up/sa are null when unknown or not applicable: a rule on a null metric is never evaluated. */
export interface LinkSample {
  id: string;
  up: boolean | null;
  utilPct: number | null;
  errPct: number | null;
  sa: boolean | null;
}
export type AlertState = 'pending' | 'firing' | 'cleared';
export interface Alert {
  rule: string;
  link: string;
  severity: Severity;
  state: AlertState;
  /** consecutive samples in which the condition held */
  n: number;
}
export type Phase = 'baseline' | 'fault' | 'alert' | 'recovered' | 'cleared';
export const PHASES: readonly Phase[] = ['baseline', 'fault', 'alert', 'recovered', 'cleared'];
export interface TopTalker {
  ip: string;
  bytes: number;
}
export interface MonitorStep {
  phase: Phase;
  label: string;
  at: string;
  links: LinkSample[];
  topTalkers: TopTalker[];
  alerts: Alert[];
  errors: string[];
}
export interface MonitorCheck {
  name: string;
  passed: boolean;
}
export interface MonitorEvidence {
  scenarioId: string;
  ranAt: string;
  env: string;
  capacityBps: number;
  steps: MonitorStep[];
  checks: MonitorCheck[];
  injectOk: boolean;
  recoverOk: boolean;
}
export interface MonitorCmd {
  node: string;
  cmd: string;
}
export interface MonitorScenario {
  id: string;
  title: string;
  summary: string;
  setup: MonitorCmd[];
  inject: MonitorCmd[];
  recover: MonitorCmd[];
  teardown: MonitorCmd[];
  settleSec: number;
  expect: { firing: { rule: string; link: string }[]; topTalker?: string };
  rootCause: string;
  fix: string;
  prevention: string;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nullOr = <T>(f: (v: unknown) => v is T) => (v: unknown): v is T | null => v === null || f(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const METRICS: readonly string[] = ['up', 'utilPct', 'errPct', 'sa'];
const OPS: readonly string[] = ['>=', '<=', '==', '>', '<'];
const SEVS: readonly string[] = ['warning', 'critical'];
const SITES: readonly string[] = ['hq', 'br1', 'br2'];
const KINDS: readonly string[] = ['wan', 'tunnel'];

/* ---------- parsers (throw Error naming the field) ---------- */

const need = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

export function parseThresholds(raw: unknown): Thresholds {
  need(isObj(raw), 'thresholds: object required');
  const o = raw as Obj;
  need(isNum(o.forSamples) && o.forSamples >= 1 && Number.isInteger(o.forSamples), 'thresholds.forSamples: integer >= 1');
  need(Array.isArray(o.rules) && o.rules.length > 0, 'thresholds.rules: non-empty array');
  const ids = new Set<string>();
  const rules = (o.rules as unknown[]).map((r, i): Rule => {
    need(isObj(r), `rules[${i}]: object required`);
    const x = r as Obj;
    need(isStr(x.id) && x.id !== '', `rules[${i}].id`);
    need(!ids.has(x.id as string), `rules[${i}].id duplicate`);
    ids.add(x.id as string);
    need(isStr(x.title), `rules[${i}].title`);
    need(isStr(x.metric) && METRICS.includes(x.metric), `rules[${i}].metric`);
    need(isStr(x.op) && OPS.includes(x.op), `rules[${i}].op`);
    need(isNum(x.value), `rules[${i}].value`);
    need(isStr(x.severity) && SEVS.includes(x.severity), `rules[${i}].severity`);
    need(x.appliesTo === undefined || (isStr(x.appliesTo) && KINDS.includes(x.appliesTo)), `rules[${i}].appliesTo`);
    return x as unknown as Rule;
  });
  return { forSamples: o.forSamples as number, rules };
}

export function parseMonitorConfig(raw: unknown): MonitorConfig {
  need(isObj(raw), 'monitor: object required');
  const o = raw as Obj;
  need(isObj(o.collector) && isStr(o.collector.ip) && isNum(o.collector.port), 'monitor.collector');
  need(isObj(o.snmp) && isStr(o.snmp.community) && o.snmp.community !== '' && isNum(o.snmp.port) && isStr(o.snmp.version), 'monitor.snmp');
  need(isNum(o.capacityBps) && o.capacityBps > 0, 'monitor.capacityBps');
  need(isNum(o.intervalSec) && o.intervalSec > 0, 'monitor.intervalSec');
  need(isNum(o.flowWaitSec) && o.flowWaitSec >= 0, 'monitor.flowWaitSec');
  need(isNum(o.topN) && o.topN >= 1, 'monitor.topN');
  need(Array.isArray(o.links) && o.links.length > 0, 'monitor.links');
  const ids = new Set<string>();
  for (const [i, l] of (o.links as unknown[]).entries()) {
    need(isObj(l), `links[${i}]`);
    const x = l as Obj;
    for (const k of ['id', 'label', 'node', 'ifName']) need(isStr(x[k]) && x[k] !== '', `links[${i}].${k}`);
    need(isStr(x.site) && SITES.includes(x.site), `links[${i}].site`);
    need(isStr(x.kind) && KINDS.includes(x.kind), `links[${i}].kind`);
    need(x.kind !== 'tunnel' || isStr(x.saChild), `links[${i}].saChild required for tunnel`);
    need(!ids.has(x.id as string), `links[${i}].id duplicate`);
    ids.add(x.id as string);
  }
  return raw as MonitorConfig;
}

function parseCmds(v: unknown, where: string): MonitorCmd[] {
  need(Array.isArray(v), `${where}: array required`);
  return (v as unknown[]).map((c, i) => {
    need(isObj(c) && isStr(c.node) && isStr(c.cmd), `${where}[${i}]: {node, cmd} required`);
    return { node: (c as Obj).node as string, cmd: (c as Obj).cmd as string };
  });
}

export function parseMonitorScenario(raw: unknown): MonitorScenario {
  need(isObj(raw), 'monitor scenario: object required');
  const o = raw as Obj;
  need(isStr(o.id) && /^M\d+$/.test(o.id), 'monitor scenario.id must match M<number>');
  for (const k of ['title', 'summary', 'rootCause', 'fix', 'prevention']) need(isStr(o[k]) && o[k] !== '', `${o.id}.${k}`);
  need(isNum(o.settleSec) && o.settleSec >= 0, `${o.id}.settleSec`);
  need(isObj(o.expect), `${o.id}.expect`);
  const ex = o.expect as Obj;
  need(Array.isArray(ex.firing) && ex.firing.length > 0, `${o.id}.expect.firing`);
  for (const [i, f] of (ex.firing as unknown[]).entries()) need(isObj(f) && isStr(f.rule) && isStr(f.link), `${o.id}.expect.firing[${i}]`);
  need(ex.topTalker === undefined || isStr(ex.topTalker), `${o.id}.expect.topTalker`);
  return {
    id: o.id as string,
    title: o.title as string,
    summary: o.summary as string,
    setup: parseCmds(o.setup, `${o.id}.setup`),
    inject: parseCmds(o.inject, `${o.id}.inject`),
    recover: parseCmds(o.recover, `${o.id}.recover`),
    teardown: parseCmds(o.teardown, `${o.id}.teardown`),
    settleSec: o.settleSec as number,
    expect: o.expect as MonitorScenario['expect'],
    rootCause: o.rootCause as string,
    fix: o.fix as string,
    prevention: o.prevention as string,
  };
}

const isLinkSample = (v: unknown): v is LinkSample =>
  isObj(v) && isStr(v.id) && nullOr(isBool)(v.up) && nullOr(isNum)(v.utilPct) && nullOr(isNum)(v.errPct) && nullOr(isBool)(v.sa);
const isAlert = (v: unknown): v is Alert =>
  isObj(v) && isStr(v.rule) && isStr(v.link) && isStr(v.severity) && SEVS.includes(v.severity) &&
  (v.state === 'pending' || v.state === 'firing' || v.state === 'cleared') && isNum(v.n);
const isStep = (v: unknown): v is MonitorStep =>
  isObj(v) && isStr(v.phase) && (PHASES as readonly string[]).includes(v.phase) && isStr(v.label) && isStr(v.at) &&
  Array.isArray(v.links) && v.links.every(isLinkSample) &&
  Array.isArray(v.topTalkers) && v.topTalkers.every((t) => isObj(t) && isStr(t.ip) && isNum(t.bytes)) &&
  Array.isArray(v.alerts) && v.alerts.every(isAlert) &&
  Array.isArray(v.errors) && v.errors.every(isStr);

/** Type guard used by the portal: anything malformed is treated as "not run". */
export function isMonitorEvidence(v: unknown): v is MonitorEvidence {
  return (
    isObj(v) && isStr(v.scenarioId) && isStr(v.ranAt) && isStr(v.env) && isNum(v.capacityBps) &&
    isBool(v.injectOk) && isBool(v.recoverOk) &&
    Array.isArray(v.steps) && v.steps.every(isStep) &&
    Array.isArray(v.checks) && v.checks.every((c) => isObj(c) && isStr(c.name) && isBool(c.passed))
  );
}

/* ---------- numbers ---------- */

const round1 = (x: number) => Math.round(x * 10) / 10;

/** counter delta -> bits per second. Returns null if dt <= 0 or the counter went backwards (reset/wrap). */
export function bitsPerSec(c1: number, c2: number, dtSec: number): number | null {
  if (!(dtSec > 0) || c2 < c1) return null;
  return ((c2 - c1) * 8) / dtSec;
}
export function utilPct(inBps: number | null, outBps: number | null, capacityBps: number): number | null {
  const v = [inBps, outBps].filter((x): x is number => x !== null);
  if (v.length === 0 || !(capacityBps > 0)) return null;
  return round1((Math.max(...v) / capacityBps) * 100);
}
/** errors / (packets + errors) in percent; 0 when the link carried nothing. */
export function errPct(dErr: number, dPkts: number): number | null {
  if (dErr < 0 || dPkts < 0) return null;
  const total = dErr + dPkts;
  return total === 0 ? 0 : round1((dErr / total) * 100);
}

/* ---------- alert evaluation ---------- */

export function metricValue(s: LinkSample, m: Metric): number | null {
  switch (m) {
    case 'up': return s.up === null ? null : s.up ? 1 : 0;
    case 'sa': return s.sa === null ? null : s.sa ? 1 : 0;
    case 'utilPct': return s.utilPct;
    case 'errPct': return s.errPct;
  }
}
/** Always compares NUMBERS (never strings): "0" must not satisfy ">= 100". */
export function compare(op: Op, actual: number, value: number): boolean {
  switch (op) {
    case '>=': return actual >= value;
    case '<=': return actual <= value;
    case '==': return actual === value;
    case '>': return actual > value;
    case '<': return actual < value;
  }
}

/**
 * One evaluation tick. A condition must hold for `forSamples` consecutive samples to fire
 * (pending until then). A firing alert that stops holding is reported once as `cleared`.
 */
export function evaluateStep(prev: Alert[], samples: LinkSample[], th: Thresholds, links: LinkDef[]): Alert[] {
  const kind = new Map(links.map((l) => [l.id, l.kind]));
  const before = new Map(prev.filter((a) => a.state !== 'cleared').map((a) => [`${a.rule}|${a.link}`, a]));
  const out: Alert[] = [];
  for (const s of samples) {
    for (const r of th.rules) {
      if (r.appliesTo && kind.get(s.id) !== r.appliesTo) continue;
      const key = `${r.id}|${s.id}`;
      const p = before.get(key);
      const v = metricValue(s, r.metric);
      const holds = v !== null && compare(r.op, v, r.value);
      if (holds) {
        const n = (p?.n ?? 0) + 1;
        out.push({ rule: r.id, link: s.id, severity: r.severity, state: n >= th.forSamples ? 'firing' : 'pending', n });
      } else if (p && p.state === 'firing') {
        out.push({ rule: r.id, link: s.id, severity: r.severity, state: 'cleared', n: 0 });
      }
    }
  }
  return out;
}
export const firing = (alerts: Alert[]): Alert[] => alerts.filter((a) => a.state === 'firing');

/* ---------- collector command builders / parsers ---------- */

const SAFE = /^[A-Za-z0-9._-]+$/;
/**
 * SNMP poll of one interface twice, `intervalSec` apart, plus IPsec SA count for tunnels.
 * The time base is the agent's own sysUpTime, fetched in the SAME request as the counters, so the
 * rate is not skewed by the latency of the snmpget calls.
 */
export function buildPollCommand(link: LinkDef, cfg: MonitorConfig): string {
  for (const v of [link.ifName, cfg.snmp.community, link.saChild ?? 'x']) need(SAFE.test(v), `unsafe value in poll command: ${v}`);
  const g =
    `snmpget -v2c -c ${cfg.snmp.community} -Oqevt 127.0.0.1:${cfg.snmp.port} DISMAN-EVENT-MIB::sysUpTimeInstance ` +
    ['ifOperStatus', 'ifHCInOctets', 'ifHCOutOctets', 'ifInErrors', 'ifOutErrors', 'ifInUcastPkts', 'ifOutUcastPkts']
      .map((o) => `IF-MIB::${o}.$IDX`).join(' ');
  const parts = [
    `IDX=$(cat /sys/class/net/${link.ifName}/ifindex)`,
    `G() { ${g} 2>&1 | tr '\\n' ' '; echo; }`,
    `echo "V1 $(G)"`, `sleep ${cfg.intervalSec}`, `echo "V2 $(G)"`,
  ];
  if (link.saChild) parts.push(`echo "S $(swanctl --list-sas 2>/dev/null | grep ${link.saChild} | grep -c INSTALLED)"`);
  return parts.join('; ');
}

interface Counters { ticks: number; oper: number; inOct: number; outOct: number; inErr: number; outErr: number; inPk: number; outPk: number }
export interface Poll { v1: Counters; v2: Counters; sa: number | null }

function counters(line: string | undefined): Counters {
  const nums = (line ?? '').trim().split(/\s+/).map(Number);
  need(nums.length === 8 && nums.every((n) => Number.isFinite(n)), `unparseable SNMP reply: "${line ?? ''}"`);
  const [ticks, oper, inOct, outOct, inErr, outErr, inPk, outPk] = nums;
  return { ticks, oper, inOct, outOct, inErr, outErr, inPk, outPk };
}
export function parsePoll(stdout: string): Poll {
  const m = new Map<string, string>();
  for (const l of stdout.split('\n')) {
    const i = l.indexOf(' ');
    if (i > 0) m.set(l.slice(0, i), l.slice(i + 1));
  }
  const s = m.get('S');
  return { v1: counters(m.get('V1')), v2: counters(m.get('V2')), sa: s === undefined ? null : Number(s) > 0 ? 1 : 0 };
}
export function computeSample(link: LinkDef, p: Poll, cfg: MonitorConfig): LinkSample {
  const dt = (p.v2.ticks - p.v1.ticks) / 100; // sysUpTime is in 1/100 s
  const inBps = bitsPerSec(p.v1.inOct, p.v2.inOct, dt);
  const outBps = bitsPerSec(p.v1.outOct, p.v2.outOct, dt);
  return {
    id: link.id,
    up: p.v2.oper === 1,
    utilPct: utilPct(inBps, outBps, cfg.capacityBps),
    errPct: errPct(p.v2.inErr - p.v1.inErr + (p.v2.outErr - p.v1.outErr), p.v2.inPk - p.v1.inPk + (p.v2.outPk - p.v1.outPk)),
    sa: p.sa === null ? null : p.sa === 1,
  };
}
export const unknownSample = (id: string): LinkSample => ({ id, up: null, utilPct: null, errPct: null, sa: null });

/** nfdump `-s srcip/bytes -o csv` output (nfdump 1.7: column `byt`; older: `ibyt`) -> top talkers. Column positions come from the header line. */
export function parseNfdumpTop(csv: string, n: number): TopTalker[] {
  const lines = csv.split('\n').map((l) => l.trim()).filter(Boolean);
  const isHead = (l: string) => l.split(',').includes('val') && (l.split(',').includes('byt') || l.split(',').includes('ibyt'));
  const hi = lines.findIndex(isHead);
  need(hi >= 0, 'nfdump csv: header with val and byt/ibyt not found');
  const head = lines[hi].split(',');
  const iv = head.indexOf('val');
  const ib = head.includes('byt') ? head.indexOf('byt') : head.indexOf('ibyt');
  const rows: TopTalker[] = [];
  for (const l of lines.slice(hi + 1)) {
    const c = l.split(',');
    const bytes = Number(c[ib]);
    if (c.length !== head.length || !c[iv] || !Number.isFinite(bytes)) continue; // skips the trailing summary lines
    rows.push({ ip: c[iv], bytes });
  }
  return rows.sort((a, b) => b.bytes - a.bytes).slice(0, n);
}

/** Scenario verdicts, judged from numbers/states only. */
export function judgeScenario(s: MonitorScenario, steps: MonitorStep[]): MonitorCheck[] {
  const at = (p: Phase) => steps.find((x) => x.phase === p);
  const checks: MonitorCheck[] = [];
  const base = at('baseline');
  checks.push({ name: '정상 단계에 발생 중이거나 대기 중인 알림이 없다', passed: !!base && base.alerts.length === 0 });
  const alert = at('alert');
  for (const e of s.expect.firing) {
    checks.push({
      name: `장애 중 알림 발생: ${e.rule} @ ${e.link}`,
      passed: !!alert && firing(alert.alerts).some((a) => a.rule === e.rule && a.link === e.link),
    });
  }
  if (s.expect.topTalker) {
    checks.push({ name: `상위 N 1위가 ${s.expect.topTalker}`, passed: !!alert && alert.topTalkers[0]?.ip === s.expect.topTalker });
  }
  const cleared = at('cleared');
  checks.push({ name: '복구 후 발생 중인 알림이 없다', passed: !!cleared && firing(cleared.alerts).length === 0 });
  const rec = at('recovered');
  checks.push({
    name: '복구 직후 알림이 해제(cleared)로 보고된다',
    passed: !!rec && !!cleared && [...rec.alerts, ...cleared.alerts].some((a) => a.state === 'cleared'),
  });
  return checks;
}
