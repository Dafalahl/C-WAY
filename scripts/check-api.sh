#!/usr/bin/env bash
# usage: ./check-api.sh https://c-way.vercel.app
set -uo pipefail
BASE="${1:?usage: ./check-api.sh https://url-kamu}"
echo "== 5x GET $BASE/api/traffic"
for i in 1 2 3 4 5; do
  curl -s -o /tmp/api_body.txt \
    -w "run $i | status: %{http_code} | ttfb: %{time_starttransfer}s | total: %{time_total}s | ukuran: %{size_download} B\n" \
    "$BASE/api/traffic"
  [ "$i" = 1 ] && { echo "   isi respons (maks 300 byte):"; head -c 300 /tmp/api_body.txt; echo; }
done
echo "== header API"
curl -sI "$BASE/api/traffic" | grep -iE "^(HTTP|cache-control|content-encoding|age|x-vercel)" || true
