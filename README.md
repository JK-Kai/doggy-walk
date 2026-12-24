# Leashline

Leashline is a static, single-page map of every place in Winnipeg to walk a dog: City off-leash
areas, seasonal community-centre rinks and on-leash parks. It is plain HTML, CSS and vanilla
JavaScript with no build step and no backend. [`plan.md`](plan.md) is the full spec.

## Status

Phase 1, the page shell, is built: the header, the rules, the rinks table and the about section.
The map and the place list come in later phases of `plan.md`, so the map area and the list are
empty for now. The page shows the static "43 places" count; it does not list the places yet.

## Run it locally

You need `node` 18 or newer. Nothing else to install.

```bash
npx serve . -l tcp://127.0.0.1:5173
```

Open http://127.0.0.1:5173. The map and park boundaries load from the internet; the page still
works without them.

## Run the checks

```bash
node --test
bash factory/checks.sh
```

`node --test` runs the unit tests in `tests/`. `bash factory/checks.sh` is the full gate: it
checks the JSON and JavaScript files, the pinned CDN versions, the attribution and disclaimer,
and that no secrets are committed. The script needs bash, git, python3 and node 18 or newer.

## Turn on GitHub Pages

GitHub Pages is currently off for this repository. To publish the site:

1. Open the repository's Settings, then Pages.
2. Under Build and deployment, set Source to "Deploy from a branch".
3. Set the branch to `main` and the folder to `/ (root)`, then select Save.

The site would then be at https://jk-kai.github.io/doggy-walk/. See
[GitHub's guide to publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

This README does not cover Azure Static Web Apps, editing `data/parks.json` or OpenStreetMap
snapshots. Those come in phase 7 of `plan.md`.
