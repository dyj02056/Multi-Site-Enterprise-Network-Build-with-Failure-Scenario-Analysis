#!/bin/sh
# hq-sw: VLAN-aware bridge. eth1 = trunk to hq-r, eth2.. = access ports. Idempotent.
set -eu
ip link show br0 >/dev/null 2>&1 || ip link add br0 type bridge vlan_filtering 1
ip link set br0 up
for p in eth1 eth2 eth3 eth4; do
  ip link show $p >/dev/null 2>&1 || continue
  ip link set $p master br0; ip link set $p up
done
bridge vlan add dev eth1 vid 10
bridge vlan add dev eth1 vid 20
bridge vlan add dev eth1 vid 30
bridge vlan add dev eth1 vid 99
bridge vlan add dev eth2 vid 10 pvid untagged
bridge vlan del dev eth2 vid 1 2>/dev/null || true
bridge vlan add dev eth3 vid 20 pvid untagged
bridge vlan del dev eth3 vid 1 2>/dev/null || true
bridge vlan add dev eth4 vid 30 pvid untagged
bridge vlan del dev eth4 vid 1 2>/dev/null || true
bridge vlan del dev eth1 vid 1 2>/dev/null || true
# management SVI (VLAN 99)
bridge vlan add dev br0 vid 99 self
ip link show br0.99 >/dev/null 2>&1 || ip link add link br0 name br0.99 type vlan id 99
ip addr replace 10.1.99.2/24 dev br0.99; ip link set br0.99 up
ip route replace default via 10.1.99.1
