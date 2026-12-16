# Router/switch node image for containerlab (kind: linux).
# Base quay.io/frrouting/frr:10.2.6 (pinned, Alpine-based): ships zebra/ospfd/vtysh.
# Monitoring (N-2): net-snmp(+tools) = snmpd/snmpget, softflowd = NetFlow v9 exporter, nfdump = nfcapd collector + nfdump.
# Everything else is a plain `apk` package; `bridge` and `ip` come from iproute2.
FROM quay.io/frrouting/frr:10.2.6

RUN apk add --no-cache \
      strongswan \
      nftables iproute2 iproute2-tc iputils-ping tcpdump \
      net-snmp net-snmp-tools softflowd nfdump \
 && mkdir -p /lab /etc/swanctl

# containerlab starts the node idle; per-node setup.sh is run through `exec:` in watchtek.clab.yml.
ENTRYPOINT []
CMD ["sleep", "infinity"]
