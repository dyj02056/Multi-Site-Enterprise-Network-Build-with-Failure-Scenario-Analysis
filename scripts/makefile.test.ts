import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

function findSh(): string | null {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    for (const name of ['sh', 'sh.exe']) {
      const p = join(dir, name);
      if (dir && existsSync(p)) return p;
    }
  }
  return null;
}
const sh = findSh();

describe('환경/배포 설정', () => {
  it('Makefile .PHONY 에 모든 타깃이 선언된다', () => {
    const mk = read('Makefile');
    const phony = mk.match(/^\.PHONY:(.*)$/m)?.[1] ?? '';
    for (const t of ['up', 'down', 'scenarios', 'validate', 'web', 'preflight', 'all-evidence', 'monitor', 'monitor-evidence']) {
      expect(phony.split(/\s+/)).toContain(t);
      expect(mk).toMatch(new RegExp(`^${t}:`, 'm'));
    }
    expect(mk).toContain('docker build -t watchtek-node:latest lab');
    expect(mk).toContain('--reconfigure');
    expect(mk).toContain('destroy -t lab/watchtek.clab.yml --cleanup');
  });

  it('up 은 preflight 에 의존하고 scenarios 는 --env 를 넘긴다', () => {
    const mk = read('Makefile');
    expect(mk).toMatch(/^up:\s*preflight/m);
    expect(mk).toMatch(/^scenarios:\n\t.*npm run scenarios -- all --env /m);
    expect(mk).toContain('sudo -n');
    expect(mk).not.toMatch(/ENV_LABEL.*"?codespaces:/);
    expect(mk).toMatch(/\$\(if \$\(CODESPACES\),codespaces,linux\)/);
  });

  it('all-evidence 는 실패해도 항상 down 을 실행하고 저장한 rc 로 종료한다', () => {
    const mk = read('Makefile');
    expect(mk).toMatch(
      /^all-evidence:[\s\S]*?\$\(MAKE\) up[\s\S]*?\$\(MAKE\) scenarios[\s\S]*?rc=\$\$\?[\s\S]*?\$\(MAKE\) down[\s\S]*?exit \$\$rc/m,
    );
    // down 은 && 체인 밖(세미콜론 뒤)에 있어야 한다
    expect(mk).toMatch(/rc=\$\$\?; \$\(MAKE\) down; exit \$\$rc/);
  });

  it('devcontainer.json 은 유효한 JSON 이고 privileged 이다', () => {
    const dc = JSON.parse(read('.devcontainer/devcontainer.json'));
    expect(dc.privileged).toBe(true);
    expect(dc.image).toBe('mcr.microsoft.com/devcontainers/base:ubuntu-24.04');
    expect(dc.hostRequirements.cpus).toBe(2);
    expect(Object.keys(dc.features).join(' ')).toContain('docker-in-docker');
    expect(dc.postCreateCommand).toContain('containerlab.dev/setup');
    expect(dc.postCreateCommand).toContain('npm ci');
    expect(dc.postCreateCommand).toContain('install-containerlab');
    expect(dc.postCreateCommand).not.toMatch(/bash -s "all"/);
    expect(dc.postCreateCommand).not.toContain('&& npm ci');
  });

  it('vercel.json 은 nextjs 프레임워크다', () => {
    const v = JSON.parse(read('vercel.json'));
    expect(v.framework).toBe('nextjs');
    expect(v.buildCommand).toBe('npm run build');
  });

  it('preflight.sh 는 LF 이고 sh 셔뱅이며 능력 6종 각각이 검증 불가 메시지를 가진다', () => {
    const s = read('lab/preflight.sh');
    expect(s).not.toContain('\r');
    expect(s.startsWith('#!/bin/sh')).toBe(true);
    const msgs = s.split('\n').filter((l) => /fail "검증 불가:/.test(l));
    expect(msgs).toHaveLength(6);
    const joined = msgs.join('\n');
    for (const kw of ['docker 명령', 'Docker 데몬', 'containerlab', 'GRE', 'xfrm', 'nft']) {
      expect(joined).toContain(kw);
    }
    expect(s).toContain('pf-gre0');
    expect(s).toContain('trap');
    expect(s).toContain('exit 3');
    expect(s).toContain('sudo -n');
    expect(s).not.toMatch(/\$SUDO docker/);
    expect(s).toContain('docker 그룹');
  });

  it.skipIf(!sh)('docker 가 없는 PATH 에서 preflight.sh 는 종료 코드 3 과 검증 불가 메시지를 낸다', () => {
    const emptyDir = mkdtempSync(join(tmpdir(), 'pf-empty-'));
    const r = spawnSync(sh as string, [resolve(root, 'lab/preflight.sh')], {
      env: { PATH: emptyDir } as unknown as NodeJS.ProcessEnv,
      encoding: 'utf8',
    });
    expect(r.status).toBe(3);
    expect(`${r.stdout}${r.stderr}`).toContain('검증 불가:');
  });
});
