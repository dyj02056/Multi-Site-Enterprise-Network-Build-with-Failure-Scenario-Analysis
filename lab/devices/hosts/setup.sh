#!/bin/sh
# Generic host bring-up. HOST_IP (CIDR) and HOST_GW come from `env:` in watchtek.clab.yml.
set -eu
: "${HOST_IP:?HOST_IP not set}" "${HOST_GW:?HOST_GW not set}"
ip link set eth1 up
ip addr flush dev eth1   # busybox ip lacks the replace verb
ip addr add "$HOST_IP" dev eth1
ip route replace default via "$HOST_GW"
