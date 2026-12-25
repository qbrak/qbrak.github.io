#!/bin/sh
# Solve jobs side by side, one process each: scripts/jobs/all.sh outDir id [id ...]
cd "$(dirname "$0")/../.."; mkdir -p .tmp; npx esbuild scripts/jobs/prove.ts --bundle --format=esm --platform=node --outfile=.tmp/prove.mjs --log-level=error || exit 1
out=$1; shift; printf '%s\n' "$@" | xargs -P${JOBS:-4} -I{} timeout 200 node .tmp/prove.mjs "$out" {}
