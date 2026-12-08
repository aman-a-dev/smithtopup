#!/usr/bin/env sh
# Resolve a domain via Google DoH and pin it in /etc/hosts.
# Usage: ./resolve-hosts.sh shop2topup.com [github.com ...]
set -eu

for domain in "$@"; do
  ip=$(curl -s "https://dns.google/resolve?name=$domain&type=A" \
    | grep -oE '"data":"[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+"' \
    | head -1 \
    | sed 's/"data":"//; s/"$//')

  if [ -z "$ip" ]; then
    echo "! $domain: no A record returned" >&2
    continue
  fi

  # remove any stale entry for this hostname, then append the fresh one
  sed -i "/[[:space:]]$domain\$/d" /etc/hosts
  echo "$ip $domain" | tee -a /etc/hosts
done