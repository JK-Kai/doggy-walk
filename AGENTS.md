# Leashline: guide for agents

Leashline is a static, single-page map of every place in Winnipeg to walk a dog: plain HTML,
CSS and vanilla ES-module JavaScript, no build step, no backend. `plan.md` §14 moves it to React
with Vite, then adds logins, reviews and photos on Supabase. `plan.md` is the full spec
(design, data schema, features, build phases, definition of done). Factory rules (what to
reject, what needs a person, hot spots) are in `factory/project.md`.

## Set up a fresh checkout

You need `node` 22.12+ and `python3` for the checks. If there is a `package.json`, run `npm ci`
first; until then there is nothing to install.

## Run it

```bash
npx serve . -l tcp://127.0.0.1:5173
```

Open http://127.0.0.1:5173. Bind only to 127.0.0.1. Stop the server when you finish.
Once the site is on React (there is a `package.json`), run `npm run dev -- --host 127.0.0.1`
instead. The map and park boundaries load from the internet (OpenFreeMap, Overpass); the page must
still work without them.

## Test

- Unit tests use Node's built-in runner: put them next to the code or in `tests/` as
  `*.test.mjs`, importing the real modules (for example `js/geo.js`), and run
  `node --test`. React component tests are `tests/*.test.jsx` and run with Vitest (`npm test`).
- Test logic that can be wrong: open/closed times (in the city's time zone), distance and walk time,
  filters and search, OSM polygon stitching and snapping limits, city selection and data loading.

## Validate

`bash factory/checks.sh` is the gate. Run it before you finish. It checks that JSON parses,
each city's `data/<id>.json` matches the schema, JavaScript parses, unit tests pass, CDN URLs are pinned
to exact versions, attribution and the disclaimer are on the page, and no secrets are
committed. With a `package.json` it also installs, runs `npm test` and builds the site.

## Conventions

- Files and folders follow `plan.md` §3. One module per concern under `js/`.
- Colours come from the CSS custom properties in `plan.md` §4.2.
- Wrap every `localStorage` access in try/catch (`js/store.js`).
- Never put outside data (Overpass, OSM names, the URL hash) into `innerHTML`.

## Branches

Work on a branch per change and open a PR into `main`. Never push to `main` directly.
