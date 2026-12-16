#!/bin/sh
# br2-r bring-up. Idempotent; run by containerlab `exec:` after links are attached.
set -eu
WAN=198.51.100.10; ISP=198.51.100.9
ip link set lo up; ip addr replace 10.255.0.3/32 dev lo
ip link set eth1 up; ip addr replace $WAN/30 dev eth1
ip route replace default via $ISP
ip link set eth2 up
for v in 10 20 99; do
  ip link show vlan$v >/dev/null 2>&1 || ip link add link eth2 name vlan$v type vlan id $v
  ip addr replace 10.3.$v.1/24 dev vlan$v; ip link set vlan$v up
done
# GRE (MTU 1400 leaves room for ESP transport; same MTU both ends, so OSPF needs no mtu-ignore)
ip link show gre-hq >/dev/null 2>&1 || ip tunnel add gre-hq mode gre local $WAN remote 198.51.100.1 ttl 64
ip addr replace 172.16.2.2/30 dev gre-hq; ip link set gre-hq mtu 1400 multicast on up
nft flush ruleset; nft -f /lab/nftables.conf
mkdir -p /etc/swanctl && cp /lab/swanctl.conf /etc/swanctl/swanctl.conf
pgrep charon >/dev/null || { CH=$(ls /usr/lib/ipsec/charon /usr/libexec/ipsec/charon 2>/dev/null | head -n1); "$CH" >/var/log/charon.log 2>&1 & }
for i in 1 2 3 4 5 6 7 8 9 10; do [ -S /var/run/charon.vici ] && break; sleep 1; done
swanctl --load-all
cp /lab/frr.conf /etc/frr/frr.conf
sed -i -e 's/^zebra=.*/zebra=yes/' -e 's/^ospfd=.*/ospfd=yes/' /etc/frr/daemons
/usr/lib/frr/frrinit.sh restart
