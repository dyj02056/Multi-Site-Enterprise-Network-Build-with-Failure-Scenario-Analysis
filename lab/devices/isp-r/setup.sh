#!/bin/sh
# isp-r: plain forwarding router. Knows only its three WAN /30s (connected routes); no private
# subnets, no NAT, no routing daemon. ip_forward is set by the clab `sysctls:` and re-asserted here.
set -eu
sysctl -qw net.ipv4.ip_forward=1 2>/dev/null || true
ip link set eth1 up; ip addr replace 198.51.100.2/30 dev eth1   # hq-r
ip link set eth2 up; ip addr replace 198.51.100.5/30 dev eth2   # br1-r
ip link set eth3 up; ip addr replace 198.51.100.9/30 dev eth3   # br2-r
# The /30s are the only routes; make them explicit so the table is self-documenting.
ip route replace 198.51.100.0/30 dev eth1
ip route replace 198.51.100.4/30 dev eth2
ip route replace 198.51.100.8/30 dev eth3
# Monitoring (N-2): snmpd (loopback, read-only). Failures are logged and never abort bring-up.
mkdir -p /var/lib/net-snmp
pgrep snmpd >/dev/null 2>&1 || snmpd -C -c /lab/snmpd.conf -Lf /var/log/snmpd.log -p /var/run/snmpd.pid \
  || echo "SNMPD START FAILED: see /var/log/snmpd.log" >&2
