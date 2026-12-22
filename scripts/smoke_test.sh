#!/usr/bin/env bash
# End-to-end smoke test against a running stack (local Docker or a deployed URL).
#   ./scripts/smoke_test.sh                                  # frontend+API via nginx on :8080
#   ./scripts/smoke_test.sh https://your-api.onrender.com    # a deployed backend
# Leaves the shortlist as it found it.
set -euo pipefail

BASE="${1:-http://localhost:8080}"
pass() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$1"; exit 1; }
json() { python3 -c "import sys, json; d = json.load(sys.stdin); print($1)"; }

echo "Smoke test: $BASE"

[ "$(curl -fsS "$BASE/api/health" | json 'd["status"]')" = "ok" ] && pass "health + database" || fail "health"

deals=$(curl -fsS "$BASE/api/deals?strategy=flip")
[ "$(echo "$deals" | json 'd["total"]')" -ge 1 ] && pass "listings load ($(echo "$deals" | json 'd["total"]') total)" || fail "listings"
top=$(echo "$deals" | json '",".join(d["top_picks"])')
[ -n "$top" ] && pass "top picks: $top" || fail "top picks"
first=${top%%,*}

curl -fsS "$BASE/api/deals/$first?repair_adj=0.2" | json 'd["flip"]["result"]["net_profit"]' >/dev/null && pass "detail + what-if for $first" || fail "detail"

was_saved=$(curl -fsS "$BASE/api/shortlist" | json "any(i['property_id'] == '$first' for i in d)")
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/shortlist" -H 'Content-Type: application/json' -d "{\"property_id\":\"$first\",\"note\":\"smoke test\"}")
[[ "$code" =~ ^20[01]$ ]] && pass "add to shortlist ($code)" || fail "shortlist add ($code)"
[ "$(curl -fsS "$BASE/api/shortlist" | json "any(i['property_id'] == '$first' for i in d)")" = "True" ] && pass "shortlist persisted" || fail "shortlist read"
if [ "$was_saved" = "False" ]; then
  curl -fsS -X DELETE "$BASE/api/shortlist/$first" -o /dev/null && pass "cleaned up"
fi

if [[ "$BASE" == http://localhost:8080* ]]; then
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/deals/$first")" = "200" ] && pass "SPA route refresh serves the app" || fail "SPA fallback"
fi
echo "All good."
