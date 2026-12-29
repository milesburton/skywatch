# Skywatch

Educational radar, ADS-B and AIS coverage simulation for the UK and all of Europe. Vite +
TypeScript + canvas, no server. Docs (Starlight) in `docs/`.

- `npm run check` before every commit; conventional commits.
- Simulation in `src/sim/` is pure: no DOM, no mutation. Drawing in `src/view/`. Page shell in
  `src/main.ts`.
- Keep data public and approximate: radar positions from public sources, round range figures.
  Civil ATC radars may be real, each with a source link; other continental sites are notional, invented scenarios. No real events, no performance data.
  Recorded traffic samples are background only and carry no identities.
- Every scenario should teach one thing and have a test that checks it.
- Credit any new third-party file, data or library in `docs/.../reference/attribution.md`.
- Explanations go in `docs/`, code comments stay short.
- Public repo (MIT). Every push to main deploys to GitHub Pages (milesburton.com/skywatch/). Keep homelab
  specifics (hosts, addresses, internal names) out of this repo: they belong in homelab-docs.
