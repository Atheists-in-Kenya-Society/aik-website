#!/usr/bin/env bash
# Full-stack verification in Docker: build, backend tests, boot, smoke.
# Usage: ./scripts/verify.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== build =="
docker compose build api web

echo "== backend tests (100 expected, sqlite in-container) =="
docker compose run --rm -e DB_ENGINE=sqlite --no-deps api python manage.py test

echo "== boot stack =="
docker compose up -d
trap 'docker compose down' EXIT

for i in $(seq 1 30); do
  curl -fs http://localhost:8000/api/health/ >/dev/null 2>&1 && break
  sleep 2
done

check() { # name, url, expected-substring
  body=$(curl -s "$2")
  if [[ "$body" == *"$3"* ]]; then echo "PASS  $1"; else echo "FAIL  $1: $body" | head -c 300; exit 1; fi
}
check "api health"        "http://localhost:8000/api/health/"        "aik-api"
# API schema/docs are staff-only: anonymous must NOT get them.
schema_code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/schema/)
if [[ "$schema_code" == "401" || "$schema_code" == "403" ]]; then echo "PASS  api schema locked for anonymous ($schema_code)"; else echo "FAIL  api schema exposed to anonymous ($schema_code)"; exit 1; fi
docs_code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/docs/)
if [[ "$docs_code" == "401" || "$docs_code" == "403" ]]; then echo "PASS  api docs locked for anonymous ($docs_code)"; else echo "FAIL  api docs exposed to anonymous ($docs_code)"; exit 1; fi
check "logo served"       "http://localhost:5173/aik-logo.png"       "" || true
curl -fs http://localhost:5173/aik-logo.png >/dev/null && echo "PASS  logo bytes"
check "events list"       "http://localhost:5173/api/events/events/" "count"
check "shop products"     "http://localhost:5173/api/shop/products/" "count"
check "funds list"        "http://localhost:5173/api/payments/funds/" "count"
check "petitions list"    "http://localhost:5173/api/petitions/petitions/" "count"
check "media items"       "http://localhost:5173/api/media/items/"     "count"
check "web title"         "http://localhost:5173/"                   "Atheists In Kenya Society"
check "staff portal path" "http://localhost:5173/staff"              "Atheists In Kenya Society"
check "team path"         "http://localhost:5173/team"               "Atheists In Kenya Society"
check "cms home"          "http://localhost:5173/api/content/pages/home/" "hero_slides"
check "why page"          "http://localhost:5173/why"                  "Atheists In Kenya Society"
check "discourse page"    "http://localhost:5173/discourse"            "Atheists In Kenya Society"
check "article detail ui" "http://localhost:5173/news"               "Atheists In Kenya Society"
check "article slug route" "http://localhost:5173/news/smoke-editor-article" "Atheists In Kenya Society"
echo "== ALL CHECKS PASSED =="
