#!/bin/sh
# hq-r bring-up. Idempotent; run by containerlab `exec:` after links are attached.
set -eu
WAN=198.51.100.1; ISP=198.51.100.2
ip link set lo up; ip addr replace 10.255.0.1/32 dev lo
ip link set eth1 up; ip addr replace $WAN/30 dev eth1
ip route replace default via $ISP
ip link set eth2 up
for v in 10 20 30 99; do
  ip link show vlan$v >/dev/null 2>&1 || ip link add link eth2 name vlan$v type vlan id $v
  ip addr replace 10.1.$v.1/24 dev vlan$v; ip link set vlan$v up
done
# GRE (MTU 1400 leaves room for ESP transport; same MTU both ends, so OSPF needs no mtu-ignore)
mkgre() { # name peer-wan addr
  ip link show "$1" >/dev/null 2>&1 || ip tunnel add "$1" mode gre local $WAN remote "$2" ttl 64
  ip addr replace "$3" dev "$1"; ip link set "$1" mtu 1400 multicast on up
}
mkgre gre-br1 198.51.100.6 172.16.1.1/30
mkgre gre-br2 198.51.100.10 172.16.2.1/30
# nftables
nft flush ruleset; nft -f /lab/nftables.conf
# FRR (zebra + ospfd) starts first so an IPsec problem below cannot keep OSPF from coming up.
cp /lab/frr.conf /etc/frr/frr.conf
sed -i -e 's/^zebra=.*/zebra=yes/' -e 's/^ospfd=.*/ospfd=yes/' /etc/frr/daemons
/usr/lib/frr/frrinit.sh restart
# IPsec: failures are logged to stderr and do NOT abort the script (OSPF/FRR is already up).
ipsec_setup() {
  mkdir -p /etc/swanctl && cp /lab/swanctl.conf /etc/swanctl/swanctl.conf || { echo "IPSEC SETUP FAILED: copy swanctl.conf" >&2; return 1; }
  if ! pgrep charon >/dev/null; then
    CH=$(ls /usr/lib/strongswan/charon /usr/lib/ipsec/charon /usr/libexec/ipsec/charon 2>/dev/null | head -n1 || true)
    [ -n "$CH" ] || { echo "IPSEC SETUP FAILED: charon binary not found (checked /usr/lib/strongswan, /usr/lib/ipsec, /usr/libexec/ipsec)" >&2; return 1; }
    "$CH" >/var/log/charon.log 2>&1 &
  fi
  for i in 1 2 3 4 5 6 7 8 9 10; do [ -S /var/run/charon.vici ] && break; sleep 1; done
  swanctl --load-all || { echo "IPSEC SETUP FAILED: swanctl --load-all" >&2; return 1; }
  # Branch charon may answer before/after our load: retry initiate (bounded ~30s) until both SAs are ESTABLISHED.
  for i in $(seq 1 15); do
    [ "$(swanctl --list-sas 2>/dev/null | grep -c ESTABLISHED)" -ge 2 ] && break
    swanctl --initiate --child gre-br1 --timeout 5 >/dev/null 2>&1 || true
    swanctl --initiate --child gre-br2 --timeout 5 >/dev/null 2>&1 || true
    sleep 2
  done
}
ipsec_setup || echo "IPSEC SETUP FAILED: see messages above and /var/log/charon.log" >&2
# Monitoring (N-2): snmpd (loopback, read-only). Failures are logged and never abort bring-up.
mkdir -p /var/lib/net-snmp
pgrep snmpd >/dev/null 2>&1 || snmpd -C -c /lab/snmpd.conf -Lf /var/log/snmpd.log -p /var/run/snmpd.pid \
  || echo "SNMPD START FAILED: see /var/log/snmpd.log" >&2
# NetFlow v9 export of the LAN VLANs to the collector (mon node, mgmt network).
COLLECTOR=172.20.20.100:2055
for v in 10 20 30; do
  pgrep -f "softflowd.*vlan$v " >/dev/null 2>&1 || softflowd -i vlan$v -n $COLLECTOR -v 9 -t maxlife=10 -p /var/run/softflowd-vlan$v.pid -c /var/run/softflowd-vlan$v.ctl \
    || echo "SOFTFLOWD START FAILED: vlan$v" >&2
done
