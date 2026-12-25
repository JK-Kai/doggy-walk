# Leashline

Leashline is a static, single-page map of every place in Winnipeg to walk a dog: City off-leash
areas, seasonal community-centre rinks and on-leash parks. It is plain HTML, CSS and vanilla
JavaScript with no build step and no backend. [`plan.md`](plan.md) is the full spec.

## Status

Phases 1 to 3 of `plan.md` are built: the page shell, the list of places with search, filters
and details, and the street map with a pin for each place. A city picker also opens Vancouver's
off-leash areas (phase 3b); Toronto comes next. Still to come: "Near me" and distances
(phase 4), park boundaries (phase 5), and deep links and Share (phase 6).

## Run it locally

You need `node` 18 or newer. Nothing else to install.

```bash
npx serve . -l tcp://127.0.0.1:5173
```

Open http://127.0.0.1:5173. The page loads its fonts from Google Fonts, the map
library from unpkg and the map from OpenFreeMap. The list still works without them.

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
