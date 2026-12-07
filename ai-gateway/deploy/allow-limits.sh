#!/usr/bin/env bash
# Let the backend read gateway capabilities through the school HTTPS proxy.
# Without /api/limits the backend falls back to the old review format, where the model
# must copy station metadata itself and analyses fail at REVIEW_STATION_CLAIM_*.
# /api/limits still requires a gateway key; only /healthz is unauthenticated.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run: sudo bash allow-limits.sh'; exit 1; }
conf=/etc/oneuldo-caddy/Caddyfile
[[ -f $conf ]] || { echo "Missing $conf"; exit 1; }

# 1. The gateway itself must already serve /api/limits (current jar).
code=$(curl --max-time 5 -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8081/api/limits)
if [[ $code == 404 ]]; then
    echo 'The installed gateway jar has no /api/limits. Run update-schema.sh first.'; exit 1
fi
[[ $code == 401 ]] || { echo "Unexpected unauthenticated gateway status: $code"; exit 1; }

# 2. Add the path to the proxy allowlist (once), keeping a backup.
if grep -q '/api/limits' "$conf"; then
    echo 'Proxy already allows /api/limits.'
else
    backup="$conf.before-limits-$(date +%Y%m%d-%H%M%S)"
    cp -a "$conf" "$backup"
    sed -i 's#@api path /api/chat /api/tags /healthz#@api path /api/chat /api/tags /api/limits /healthz#' "$conf"
    grep -q '/api/limits' "$conf" || { echo 'Allowlist line not found; nothing changed.'; cp -a "$backup" "$conf"; exit 1; }
    if ! systemctl restart oneuldo-https; then
        cp -a "$backup" "$conf"; systemctl restart oneuldo-https
        echo "Restart failed; restored $backup"; exit 1
    fi
    echo "Proxy updated. Backup: $backup"
fi

# 3. Verify through HTTPS: still 401 without a key, capabilities with the admin key.
ready=false
for attempt in {1..20}; do
    code=$(curl --max-time 5 --noproxy '*' --resolve oneuldo.duckdns.org:443:127.0.0.1 \
        -sS -o /dev/null -w '%{http_code}' https://oneuldo.duckdns.org/api/limits || true)
    [[ $code == 401 ]] && { ready=true; break; }
    sleep 1
done
[[ $ready == true ]] || { echo "HTTPS /api/limits returned $code (expected 401 without a key)"; exit 1; }
printf 'Authorization: Bearer %s\n' "$(cat /etc/oneuldo-ai/issued/admin-mac.key)" \
    | curl --max-time 10 --noproxy '*' --resolve oneuldo.duckdns.org:443:127.0.0.1 \
        -fsS -H @- https://oneuldo.duckdns.org/api/limits \
    | python3 -c 'import json,sys; d=json.load(sys.stdin); print("compactSourceSchemas =", d.get("compactSourceSchemas"), "| concretePracticeSchemaVersion =", d.get("concretePracticeSchemaVersion"), "| contextLengths =", d.get("contextLengths"))'
echo 'LIMITS_READY'
