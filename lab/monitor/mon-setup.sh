#!/bin/sh
# mon: NetFlow collector (nfcapd). Flow files rotate every 10 s so short scenarios can read them.
set -eu
mkdir -p /var/nfcapd
pgrep nfcapd >/dev/null 2>&1 || nfcapd -D -w /var/nfcapd -p 2055 -t 10 -P /var/run/nfcapd.pid \
  || nfcapd -D -l /var/nfcapd -p 2055 -t 10 -P /var/run/nfcapd.pid \
  || echo "NFCAPD START FAILED" >&2
