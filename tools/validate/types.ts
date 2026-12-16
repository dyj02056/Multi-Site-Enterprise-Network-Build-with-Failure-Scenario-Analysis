// Leaf module: shared types only. No Node-only imports (portal and harness import it too).

export type CheckId =
  | 'ipUnique'
  | 'subnetOverlap'
  | 'ospfCoverage'
  | 'ospfTimers'
  | 'ipsecPeerMatch'
  | 'aclOrder'
  | 'natExemption'
  | 'vlanTrunk';

export const CHECK_IDS: readonly CheckId[] = [
  'ipUnique',
  'subnetOverlap',
  'ospfCoverage',
  'ospfTimers',
  'ipsecPeerMatch',
  'aclOrder',
  'natExemption',
  'vlanTrunk',
];

export interface Finding {
  check: CheckId | 'parse';
  severity: 'error' | 'warn';
  device: string;
  message: string;
}

export type DeviceRole = 'router' | 'switch' | 'host';
export type Site = 'hq' | 'br1' | 'br2' | 'isp';

export interface IpInterface {
  name: string;
  /** CIDR string, e.g. "10.1.10.1/24" */
  ip?: string;
  vlan?: number;
}

export interface IpDevice {
  name: string;
  role: DeviceRole;
  site: Site;
  interfaces: IpInterface[];
}

export interface IpPlan {
  vlans: { id: number; name: string; subnets: { hq?: string; br1?: string; br2?: string } }[];
  wan: { a: string; b: string; subnet: string }[];
  tunnels: { a: string; b: string; subnet: string }[];
  devices: IpDevice[];
}

export interface LabConfig {
  ipplan: IpPlan;
  /** keys are paths relative to lab/, e.g. "devices/hq-r/frr.conf"; values are LF-normalized text */
  files: Record<string, string>;
  /** set by the loader when ipplan.json is missing or not valid JSON */
  ipplanError?: string;
}
