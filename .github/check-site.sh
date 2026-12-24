#!/usr/bin/env bash
# Asks the live site for its review counts, which come straight from the
# database. Three failures in a row = the database (or site) is not answering.
# Read-only, stores nothing. The "bot" in the name lets it past the site's firewall check.
url="${CHECK_URL:-https://cardhoondo.com/api/stats}"
for try in 1 2 3; do
  body=$(curl -s -m 20 -A "CarDhoondo-uptime-bot" -w '\n%{http_code} %{time_total}s' "$url")
  echo "Try $try: $(echo "$body" | tail -1)"
  if echo "$body" | tail -1 | grep -q '^200 ' && echo "$body" | grep -qE '"claims":[1-9]'; then
    echo "OK: the database is answering."
    exit 0
  fi
  [ "$try" -lt 3 ] && sleep "${CHECK_GAP:-30}"
done
echo "::error::CarDhoondo's database is not answering. Find my car is probably failing. If this repeats, restart the project in the Supabase dashboard (Project Settings, General, Restart project)."
exit 1
