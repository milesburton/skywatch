---
title: Hosting
description: Where Skywatch is published, and how to host a copy yourself.
---

Skywatch is a static site: once built, it is a folder of files with no server-side code and nothing
loaded from other sites. Everything, including the satellite orbits and the coastline, is bundled.

## GitHub Pages

Every push to `main` that passes CI is built and published to GitHub Pages, at
**https://milesburton.com/skywatch/** (`.github/workflows/ci.yml`, the `pages` and `deploy` jobs).
The build uses relative paths (`base: './'` in `vite.config.ts`), so the same files work at the root
of a site or under a sub-path.

## Hosting it yourself

Any static file server will do: run `npm run build` and serve `dist/`.

`deploy/serve.ts` is a small server for this: plain Node with no dependencies, run directly by Node's
type stripping (Node 22 or later). It serves only files under `dist/`, answers `/health`, caches the
content-hashed `assets/` for a year and the page not at all, and sends a strict Content Security
Policy. Set `PORT`, `HOST` and `STATIC_DIR` to taste; it listens on `127.0.0.1:8790` by default, for
use behind a reverse proxy that provides HTTPS.

`deploy/skywatch.service` is a systemd unit that runs it with sandboxing and a 128 MB memory cap, and
`deploy/deploy.sh` builds, copies `dist/`, the server and the unit to a host over SSH, restarts the
service and checks `/health`:

```sh
SKYWATCH_HOST=user@host npm run deploy
```

It expects the app in `~/skywatch` on that host, and the unit installed in `/etc/systemd/system/`.
