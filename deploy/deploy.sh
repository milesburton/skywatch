#!/usr/bin/env bash
# Builds Skywatch and copies it to a self-hosted server. See docs: guides/hosting.
set -euo pipefail
HOST="${SKYWATCH_HOST:?set SKYWATCH_HOST to user@host}"
cd "$(dirname "$0")/.."
npm run build
rsync -a --delete dist/ "$HOST:skywatch/dist/"
rsync -a deploy/serve.ts deploy/skywatch.service "$HOST:skywatch/deploy/"
rsync -a package.json "$HOST:skywatch/"
ssh "$HOST" 'sudo systemctl restart skywatch && sleep 1 && curl -sf http://127.0.0.1:8790/health && echo " healthy"'
