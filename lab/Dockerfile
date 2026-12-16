# Router/switch node image for containerlab (kind: linux).
# Base quay.io/frrouting/frr:10.2.6 (pinned, Alpine-based): ships zebra/ospfd/vtysh.
# Everything else is a plain `apk` package; `bridge` and `ip` come from iproute2.
FROM quay.io/frrouting/frr:10.2.6

RUN apk add --no-cache \
      strongswan strongswan-swanctl \
      nftables iproute2 iputils-ping tcpdump \
 && mkdir -p /lab /etc/swanctl

# containerlab starts the node idle; per-node setup.sh is run through `exec:` in watchtek.clab.yml.
ENTRYPOINT []
CMD ["sleep", "infinity"]
