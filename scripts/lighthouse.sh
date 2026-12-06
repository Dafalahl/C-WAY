#!/usr/bin/env bash
# usage: ./lighthouse.sh https://c-way.vercel.app baseline-vercel
# Butuh: node/npm, chromium, jq
set -euo pipefail
URL="${1:?usage: ./lighthouse.sh URL LABEL}"; LABEL="${2:?LABEL}"
OUT="results/$LABEL"; mkdir -p "$OUT"
export CHROME_PATH="${CHROME_PATH:-/usr/bin/chromium}"

code=$(curl -s -o /dev/null -w '%{http_code}' "${URL%/}/api/traffic" || echo 000)
if [ "$code" != "200" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "STOP: /api/traffic mengembalikan HTTP $code. Perbaiki dulu (lihat check-api.sh)."; exit 1
fi

median() { sort -n | awk '{a[NR]=$1} END{print a[int((NR+1)/2)]}'; }
for form in mobile desktop; do
  extra=""; [ "$form" = desktop ] && extra="--preset=desktop"
  for i in 1 2 3 4 5; do
    npx --yes lighthouse "$URL" $extra --output=json --output=html \
      --output-path="$OUT/lh-$form-$i" \
      --chrome-flags="--headless=new --no-sandbox" --quiet
  done
  echo "== $form (median dari 5 run)"
  for m in first-contentful-paint largest-contentful-paint total-blocking-time \
           cumulative-layout-shift speed-index server-response-time; do
    printf "%-28s" "$m:"
    jq -r ".audits[\"$m\"].numericValue" "$OUT"/lh-$form-*.report.json | median
  done
  printf "%-28s" "performance (0-100):"
  jq -r '.categories.performance.score*100' "$OUT"/lh-$form-*.report.json | median
done | tee "$OUT/lighthouse-median.txt"
