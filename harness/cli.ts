import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadScenarios } from '../src/lib/scenario-fs';
import { dockerExec } from './docker';
import { runScenario } from './runner';

const pexec = promisify(execFile);

function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function sha(): Promise<string> {
  try {
    return (await pexec('git', ['rev-parse', '--short', 'HEAD'])).stdout.trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const lab = arg(argv, '--lab') ?? 'watchtek';
  const env = arg(argv, '--env') ?? `local:${await sha()}`;
  const skip = new Set<number>();
  for (const f of ['--lab', '--env']) {
    const i = argv.indexOf(f);
    if (i >= 0) { skip.add(i); skip.add(i + 1); }
  }
  const target = argv.find((a, i) => !skip.has(i) && !a.startsWith('--'));
  const all = loadScenarios();
  const picked = target === 'all' ? all : all.filter((s) => s.id === target);
  if (!target || picked.length === 0) {
    console.error('usage: npm run scenarios -- F1|F2|F3|F4|F5|all [--lab watchtek] [--env <string>]');
    return 1;
  }

  let running = '';
  try {
    running = (await pexec('docker', ['ps', '--filter', `name=clab-${lab}-hq-r`, '-q'])).stdout.trim();
  } catch {
    running = '';
  }
  if (!running) {
    console.error('랩이 실행 중이 아닙니다: make up 먼저');
    return 2; // never write evidence without a live lab
  }

  const exec = dockerExec(lab);
  const outDir = path.join(process.cwd(), 'evidence');
  fs.mkdirSync(outDir, { recursive: true });
  let bad = false;
  for (const s of picked) {
    console.log(`[${s.id}] ${s.title}`);
    const ev = await runScenario(s, exec, { env });
    fs.writeFileSync(path.join(outDir, `${s.id}.json`), JSON.stringify(ev, null, 2) + '\n');
    console.log(`[${s.id}] injectOk=${ev.injectOk} recoverOk=${ev.recoverOk}`);
    if (!ev.injectOk || !ev.recoverOk) bad = true;
  }
  return bad ? 1 : 0;
}

main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
