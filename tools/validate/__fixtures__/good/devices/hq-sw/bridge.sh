#!/bin/sh
ip link add br0 type bridge vlan_filtering 1
ip link set eth1 master br0
ip link set eth2 master br0
bridge vlan add dev eth1 vid 10
bridge vlan add dev eth1 vid 20
bridge vlan add dev eth1 vid 30
bridge vlan add dev eth1 vid 99
bridge vlan add dev eth2 vid 10 pvid untagged
