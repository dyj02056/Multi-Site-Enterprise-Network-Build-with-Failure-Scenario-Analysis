import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadMonitorConfig, loadMonitorScenarios, loadThresholds } from '../src/lib/monitor-fs';
import { parseArgs } from './args';
import { dockerExec } from './docker';
import { runMonitorScenario } from './monitor-runner';

const pexec = promisify(execFile);

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const usage = 'usage: npm run monitor -- M1|M2|M3|all [--lab watchtek] [--env <string>]';
  if (!args) { console.error(usage); return 1; }
  const all = loadMonitorScenarios();
  const picked = args.target === 'all' ? all : all.filter((s) => s.id === args.target);
  if (picked.length === 0) { console.error(usage); return 1; }
  let running = '';
  try {
    running = (await pexec('docker', ['ps', '--filter', `name=clab-${args.lab}-mon`, '-q'])).stdout.trim();
  } catch {
    running = '';
  }
  if (!running) { console.error('관제 노드(mon)가 실행 중이 아닙니다: make up 먼저'); return 2; } // never write evidence without a live lab

  const cfg = loadMonitorConfig();
  const th = loadThresholds();
  const exec = dockerExec(args.lab);
  const env = args.env ?? 'local';
  const outDir = path.join(process.cwd(), 'monitor-evidence');
  fs.mkdirSync(outDir, { recursive: true });
  let bad = false;
  for (const s of picked) {
    console.log(`[${s.id}] ${s.title}`);
    const ev = await runMonitorScenario(s, cfg, th, exec, { env });
    fs.writeFileSync(path.join(outDir, `${s.id}.json`), JSON.stringify(ev, null, 2) + '\n');
    const failed = ev.checks.filter((c) => !c.passed).map((c) => c.name);
    console.log(`[${s.id}] injectOk=${ev.injectOk} recoverOk=${ev.recoverOk} checks=${ev.checks.length - failed.length}/${ev.checks.length}`);
    for (const f of failed) console.log(`  ✗ ${f}`);
    if (!ev.injectOk || !ev.recoverOk || failed.length) bad = true;
  }
  return bad ? 1 : 0;
}

main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
