#!/usr/bin/env bash
# scripts/deploy-web.sh — test, build and deploy https://devkit.vuhpquang.com (Cloudflare Worker, web/wrangler.jsonc).
set -euo pipefail
cd "$(dirname "$0")/.."
npm test & tests=$!
npm run build:web
wait "$tests"
cd web && npx --yes wrangler@4 deploy
