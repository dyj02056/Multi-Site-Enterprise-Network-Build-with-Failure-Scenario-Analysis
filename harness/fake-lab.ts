import type { Exec } from './types';

// Simulated lab used by unit tests and by scripts/gen-monitor-fixtures.ts. NEVER used to produce real evidence.
/** Fake lab: poll output is derived from a mutable "world"; inject/recover commands flip it. */
export function fakeLab(world: { down: boolean; flood: boolean; saBroken: boolean }, log: string[]): Exec {
  return async (node, cmd) => {
    log.push(`${node}: ${cmd.slice(0, 40)}`);
    if (cmd.startsWith('IDX=')) {
      const ifName = /\/sys\/class\/net\/([^/]+)\//.exec(cmd)![1];
      const isBr1Wan = node === 'br1-r' && ifName === 'eth1';
      const oper = isBr1Wan && world.down ? 2 : 1;
      const out2 = isBr1Wan && world.flood ? 12_500_000 : 1000; // 12.5 MB / 10 s = 10 Mbit/s
      const sa = ifName === 'gre-br2' && world.saBroken ? 0 : 1;
      const lines = ['V1 1000 1 0 0 0 0 0 0', `V2 2000 ${oper} 0 ${out2} 0 0 0 0`]; // sysUpTime in 1/100 s: 10 s apart
      if (/gre-br/.test(ifName)) lines.push(`S ${sa}`);
      return { code: 0, stdout: lines.join('\n') + '\n' };
    }
    if (cmd.startsWith('nfdump')) {
      const rows = world.flood ? ['2026,2026,10,any,10.2.10.10,3,50,9,9,9000000,95,1,1,1', '2026,2026,10,any,10.1.30.10,3,5,9,9,4000,5,1,1,1'] : [];
      return { code: 0, stdout: ['ts,te,td,pr,val,fl,flP,pkt,pktP,byt,bytP,pps,bps,bpp', ...rows].join('\n') };
    }
    if (cmd.includes('ip link set eth1 down')) world.down = true;
    if (cmd.includes('ip link set eth1 up')) world.down = false;
    if (cmd.includes('flood.pid; while')) world.flood = true;
    if (cmd.includes('kill $(cat /tmp/flood.pid)')) world.flood = false;
    if (cmd.includes('labonly-psk-WRONG/') && cmd.includes('s/labonly-psk-hq-br2')) world.saBroken = true;
    if (cmd.includes('s/labonly-psk-WRONG/labonly-psk-hq-br2')) world.saBroken = false;
    return { code: 0, stdout: '' };
  };
}
