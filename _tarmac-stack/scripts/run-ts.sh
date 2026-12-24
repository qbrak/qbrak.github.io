#!/bin/sh
# Bundle and run a TypeScript script: scripts/run-ts.sh scripts/solve.ts [args]
set -e; cd "$(dirname "$0")/.."; s=$1; shift; mkdir -p .tmp
npx esbuild "$s" --bundle --format=esm --platform=node --outfile=.tmp/run.mjs --log-level=error
exec node .tmp/run.mjs "$@"
