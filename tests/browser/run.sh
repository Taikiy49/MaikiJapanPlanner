#!/usr/bin/env bash
# No secrets or server routes are copied. This script runs only a disposable local planner.
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
server=""
cleanup() {
  if [ -n "$server" ]; then
    kill "$server" 2>/dev/null || :
    wait "$server" 2>/dev/null || :
  fi
  rm -r "$work"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
mkdir "$work/app"
cp app/*.tsx app/*.css app/*.js "$work/app/"
cp -R lib public package.json tsconfig.json postcss.config.mjs "$work/"
ln -s "$PWD/node_modules" "$work/node_modules"
echo 'export { default } from "./planner";' > "$work/app/page.tsx"
echo 'export default { devIndicators: false }' > "$work/next.config.ts"
port=${MIAKI_TEST_PORT:-3998}
( cd "$work" && NEXT_TELEMETRY_DISABLED=1 exec node_modules/.bin/next dev --webpack --hostname 127.0.0.1 --port "$port" ) > "$work/server.log" 2>&1 &
server=$!
for _ in {1..100}; do
  if grep -q 'Ready in' "$work/server.log"; then
    node tests/browser/smoke.mjs "$port" || { cat "$work/server.log"; exit 1; }
    exit 0
  fi
  kill -0 "$server" 2>/dev/null || break
  sleep .2
done
cat "$work/server.log"
exit 1
