---
title: Developing
description: Running, testing and building Skywatch.
---

Needs Node.js 22 or later.

| Command | Does |
|---|---|
| `npm run dev` | Runs the app with live reload |
| `npm run check` | Lint (Biome), type check and tests: run before every commit |
| `npm run build` | Type checks and builds the static site into `dist/` |
| `npm run coverage` | Tests with a coverage report |
| `npm run format` | Formats everything with Biome |
| `npm --prefix docs run dev` | Runs these docs |

## Conventions

- TypeScript, functional style: the simulation is pure functions of time, and state is never
  changed in place. The one exception is the page shell in `src/main.ts`, which holds the current
  state and replaces it whole on every change.
- Conventional commits (`feat:`, `fix:`, `docs:` …), checked in CI on pull requests.
- Explanations go in these docs; code comments stay short.
- Test pure logic in `test/`; the scenarios have tests for the lesson each one teaches.

## Screenshots

Check visual changes by loading the built app in a headless browser and looking at the result. The
canvas only resizes when its size really changes, because resizing a canvas wipes it; an early
version resized on every layout change and screenshots came out blank.
