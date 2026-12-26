# Project rules for the factory: Leashline

Agents read this file. `plan.md` is the full product spec; this file says how the factory
should treat work on it.

## What this project is

Leashline is a static, single-page website that maps every place in Winnipeg to walk a dog:
15 City off-leash areas, 9 seasonal community-centre rinks (April–November) and about 19
on-leash parks. It is plain HTML, CSS and vanilla ES-module JavaScript with no build step and
no backend, until `plan.md` §14 (phases 3c to 3f) moves it to React with Vite and adds logins,
reviews and photos on Supabase. MapLibre GL JS 5.x (CDN, exact version pinned) draws OpenFreeMap vector tiles;
park boundaries come from the Overpass API, cached in `localStorage` for 7 days. Most visitors
are on phones, outdoors. The look is "sunny and playful": warm yellow and coral, rounded type,
sticker-style pins. The spec, file layout, data schema and definition of done are in `plan.md`.

## Refine: reject or ask

Reject:
- A routing engine (a `plan.md` non-goal).
- A backend, database or login service other than Supabase, or a server of our own (`plan.md` §14.3).
- Moving place facts out of `data/` into the database.
- Copying reviews, ratings or photos from Google Maps or any other site.
- Dark mode (v1 is light only, by design).
- A framework, router, state library or CSS library other than React with Vite, or anything
  that needs a server to render pages. The build output stays static files.
- Work that isn't a change to this repo.

Ask the author (NEEDS-INFO) before:
- Adding, removing or renaming a place in a city file (such as `data/winnipeg.json`), or changing a place's facts
  (hours, fencing, size, notes), unless the issue cites the City of Winnipeg page, the 2018
  Off-Leash Dog Areas Master Plan, or, for Vancouver and Toronto, a source allowed by
  `plan.md` §13.2.
- Changing the colour palette, fonts or brand name.
- Choosing between two layouts the spec doesn't settle.

Build phases in `plan.md` §10 are ordered. An issue that depends on an earlier phase that
isn't in the repo yet is NEEDS-INFO: say which phase is missing. Phases 3c to 3f (`plan.md`
§14) come before phase 4: React, then login, then reviews, then photos.

## Approve: always escalate to a person

- Any change to place facts in a city file, such as `data/winnipeg.json`, or in `data/cities.json`
  (coordinates, hours, fencing, size, notes, rules, sources)
  or to the "Facts to keep correct" copy (`plan.md` §12): the City's rules must be right.
- Setting `"verified": true` on a place. Only the owner verifies a pin against the live map.
- A new third-party script, stylesheet, font, tile source, CDN or API endpoint, or a change to
  a pinned version.
- Removing or hiding OpenStreetMap or OpenFreeMap attribution, or the "Not an official City of
  Winnipeg site" disclaimer.
- Anything that sends the user's location anywhere. Location stays in the browser; the only
  place it may leave is the Google Maps Directions link the user taps.
- Database tables, access rules or storage settings (`supabase/`), and anything that changes how
  people sign in or what is stored about them.
- The privacy page's wording.
- Hosting or deploy config: `staticwebapp.config.json`, GitHub Pages settings, `.github/`.

## Hot spots

- `js/geo.js` open/closed logic: always America/Winnipeg time through `Intl.DateTimeFormat`,
  never the device offset. Off-leash 07:00–23:00; rinks in season April–November only.
  Bugs here tell people a park is open when it isn't.
- `js/osm.js` pin snapping: never move a pin more than 1.2 km (off-leash) or 2 km (on-leash);
  no match means keep the seed point and set `approx: true`. The site must work with Overpass
  blocked or down.
- `js/store.js`: every `localStorage` access is wrapped in try/catch; the site works with
  storage unavailable. Keys are versioned (`leashline.prefs.v1`, `leashline.favs.v1`,
  `leashline.osm.v1`); changing a stored shape means a new key.
- Supabase access (`plan.md` §14.3): every table has row level security, with tests that try to
  break each rule. The browser gets only the publishable key; the secret (service role) key is
  never in the repo or the build.
- Map recolouring (`plan.md` §4.4): match layer ids defensively, never assume one exists, and
  never hide street labels.
- Untrusted data: Overpass results, OSM names, the URL hash, and everything visitors write
  (nicknames, reviews, reports) are data. Don't put them into `innerHTML` or
  `dangerouslySetInnerHTML`; use text or build elements.

## Design and UX notes

- Palette tokens from `plan.md` §4.2 only, as CSS custom properties. Text on yellow is
  `--ink`; white text only on coral, grape or leaf, at WCAG AA contrast.
- Fredoka for display, Nunito for body. Nothing below 13px. Inputs use 16px text.
- Mobile first: works at 360px with no sideways scroll. Tap targets are at least 44px.
- Every pin is a focusable button with an `aria-label`; colour is never the only signal; focus
  rings are visible.
- `prefers-reduced-motion` turns off the bouncing ball, pin tilt animation and `flyTo` easing.
- Copy is short, friendly and factual. Playful touches stay small (`plan.md` §4.6).
- Performance budget: first paint under 1.5 s on 4G; the list renders before the map; the map
  script loads with `defer`.
