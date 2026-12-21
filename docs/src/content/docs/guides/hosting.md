---
title: Hosting
description: How Skywatch runs on the homelab, and how to deploy a new version.
---

Skywatch is LAN only, at **https://skywatch.home.arpa**.

| Piece | Where |
|---|---|
| Static file server | `skywatch.service` on utah-docker (192.168.1.170), `127.0.0.1:8790`, serving `/home/miles/skywatch/dist` |
| HTTPS | `caddy-home` site `skywatch.home.arpa`, certificate from the homelab's step-ca |
| DNS | Pi-hole `custom.list`: `skywatch.home.arpa` → 192.168.1.170 |
| Monitoring | Uptime Kuma monitor 59, "Games — Skywatch (LAN)", checks `/health` |

The server is `deploy/serve.ts`: plain Node with no dependencies, run directly by Node's type
stripping. It serves only files under `dist/`, answers `/health`, caches the content-hashed
`assets/` for a year and the page not at all, and sends a strict Content Security Policy (the app
loads nothing from other sites). The unit runs it with systemd's sandboxing and a 128 MB memory cap.

## Deploying

```sh
npm run deploy
```

`deploy/deploy.sh` builds, copies `dist/`, the server and the unit to `.170`, restarts the service
and checks `/health`. If the unit file changed, copy it into `/etc/systemd/system/` and run
`sudo systemctl daemon-reload` first.

More detail, including the backups taken when it was set up, is on the homelab-docs Skywatch page.
