import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('환경/배포 설정', () => {
  it('Makefile .PHONY 에 모든 타깃이 선언된다', () => {
    const mk = read('Makefile');
    const phony = mk.match(/^\.PHONY:(.*)$/m)?.[1] ?? '';
    for (const t of ['up', 'down', 'scenarios', 'validate', 'web', 'preflight', 'all-evidence']) {
      expect(phony.split(/\s+/)).toContain(t);
      expect(mk).toMatch(new RegExp(`^${t}:`, 'm'));
    }
    expect(mk).toContain('docker build -t watchtek-node:latest lab');
    expect(mk).toContain('--reconfigure');
    expect(mk).toContain('destroy -t lab/watchtek.clab.yml --cleanup');
  });

  it('devcontainer.json 은 유효한 JSON 이고 privileged 이다', () => {
    const dc = JSON.parse(read('.devcontainer/devcontainer.json'));
    expect(dc.privileged).toBe(true);
    expect(dc.image).toBe('mcr.microsoft.com/devcontainers/base:ubuntu');
    expect(dc.hostRequirements.cpus).toBe(2);
    expect(Object.keys(dc.features).join(' ')).toContain('docker-in-docker');
    expect(dc.postCreateCommand).toContain('containerlab.dev/setup');
    expect(dc.postCreateCommand).toContain('npm ci');
  });

  it('vercel.json 은 nextjs 프레임워크다', () => {
    const v = JSON.parse(read('vercel.json'));
    expect(v.framework).toBe('nextjs');
    expect(v.buildCommand).toBe('npm run build');
  });

  it('preflight.sh 는 LF 이고 sh 셔뱅이며 검증 불가 메시지 3종을 가진다', () => {
    const s = read('lab/preflight.sh');
    expect(s).not.toContain('\r');
    expect(s.startsWith('#!/bin/sh')).toBe(true);
    expect(s.match(/검증 불가:/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(s).toContain('pf-gre0');
    expect(s).toContain('trap');
    expect(s).toContain('exit 3');
  });
});
