import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadScenarios } from '../src/lib/scenario-fs';
import { parseArgs } from './args';
import { dockerExec } from './docker';
import { runScenario } from './runner';

const pexec = promisify(execFile);

async function sha(): Promise<string> {
  try {
    return (await pexec('git', ['rev-parse', '--short', 'HEAD'])).stdout.trim() || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const usage = 'usage: npm run scenarios -- F1|F2|F3|F4|F5|all [--lab watchtek] [--env <string>]';
  if (!args) { console.error(usage); return 1; }
  const { target, lab } = args;
  const env = args.env ?? `local:${await sha()}`;
  const all = loadScenarios();
  const picked = target === 'all' ? all : all.filter((s) => s.id === target);
  if (picked.length === 0) { console.error(usage); return 1; }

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
