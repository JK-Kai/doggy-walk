# Leashline: Winnipeg Dog Walk Map (build plan)

> Hand this file to Claude Code. It describes the whole site: goals, stack, design, data, features, file layout, and what counts as done. Build it in the phases at the bottom, in order.

## 1. What we are building

Leashline is a static, single-page website that maps every place in Winnipeg where you can walk a dog. It covers three kinds of place:

1. **Off-leash areas.** These are the City's designated off-leash dog areas: 16 sites.
2. **Seasonal off-leash rinks.** Community centres open their outdoor hockey rinks as off-leash runs from April through November: 9 sites.
3. **On-leash walking parks.** A hand-picked list of good parks and trails for leashed walks: about 19 sites.

Winnipeg comes first. Vancouver and Toronto follow in phase 3b (§13), which overrides any Winnipeg-only wording elsewhere in this plan.

The site then moves to React and gains logins, reviews and photos in phases 3c to 3f (§14), which overrides any "static", "no build step" or "no backend" wording elsewhere in this plan.

The map has to be **street-accurate**: real streets, paths and park shapes from OpenStreetMap. It replaces an earlier prototype that only had a hand-drawn schematic map.

The look should be **sunny and playful**: warm yellow and coral, chunky rounded type, sticker-style pins. It should feel like a dog park on a good day, not like a city government page.

### Who it is for
- Winnipeg dog owners looking for somewhere to walk today: what is near me, is it open, is it fenced, how big is it.
- Mostly used on a phone, often outdoors. Desktop is the second priority.

### Non-goals (v1)
- No routing engine. Directions hand off to Google Maps.
- No accounts, reviews or photos until phases 3d to 3f (§14).

---

## 2. Stack and constraints

- **Frontend:** plain HTML, CSS and vanilla JS (ES modules) with no build step, until phase 3c moves it to React with Vite (§14.2). The output stays static files either way.
- **Backend:** none until phase 3d, then Supabase (§14.3).
- **Map library:** [MapLibre GL JS](https://maplibre.org/) 5.x, loaded from a CDN (for example `https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js` plus its CSS). Pin an exact version.
- **Basemap:** [OpenFreeMap](https://openfreemap.org/) vector tiles. They are free, need no API key, and include attribution. Use the style URL `https://tiles.openfreemap.org/styles/liberty`, then recolour some layers at runtime to match our palette (see §4.4).
  - Fallback: if the style fails to load within 8 s, switch to OSM raster tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, maxzoom 19) with the required "© OpenStreetMap contributors" attribution.
- **Park boundaries:** fetched at runtime from the **Overpass API** (`https://overpass-api.de/api/interpreter`, POST). They are cached in `localStorage` for 7 days. See §5.3.
- **Fonts:** Google Fonts. Use **Fredoka** (600/700) for display and **Nunito** (400/600/800) for body text.
- **Hosting:** any static host. The README must cover GitHub Pages and Azure Static Web Apps (the owner already uses Azure).
- **Browser support:** current Chrome, Safari (iOS 16+), Firefox and Edge.
- **Performance:** first paint in under 1.5 s on 4G. The map script loads `defer`, and the page shell plus the park list render before the map does.

---

## 3. File layout

```
leashline/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── app.js          # boot, state, wiring
│   ├── city.js         # which city to show, and its copy on the page
│   ├── map.js          # MapLibre setup, markers, style recolour, boundaries layer
│   ├── list.js         # sidebar cards, filters, search, detail panel
│   ├── osm.js          # Overpass fetch, polygon stitching, centroid snapping, cache
│   ├── geo.js          # distance, walk time, open/closed logic (in the city's time)
│   └── store.js        # localStorage wrapper (try/catch everywhere)
├── data/
│   ├── cities.json     # one entry per city: time zone, bounds, hours, copy (see §5.1, §13.3)
│   └── winnipeg.json   # that city's places, one file per city (see §5.1)
├── img/
│   ├── favicon.svg
│   └── og-image.png    # 1200x630 social preview
├── README.md
└── plan.md             # this file
```

---

## 4. Design

### 4.1 Mood
Sunny and playful. Think of a sticker sheet on a cream fridge door: rounded shapes, thick white outlines, small playful tilts, confident colour. Do not use pastel mush or gradients everywhere. Use flat, warm colour fields.

### 4.2 Palette (CSS custom properties)

| Token | Hex | Use |
|---|---|---|
| `--sun` | `#FFC83D` | Hero band, primary buttons, highlights |
| `--sun-deep` | `#F5A400` | Button hover, active chips |
| `--coral` | `#FF6B57` | **Off-leash** pins, badges, accents |
| `--grape` | `#8B5CF6` | **Seasonal rink** pins |
| `--leaf` | `#1FB57A` | **On-leash park** pins |
| `--sky` | `#4CC3FF` | Water on the map, info notes |
| `--cream` | `#FFF8E8` | Page background |
| `--paper` | `#FFFFFF` | Cards, panels |
| `--ink` | `#2A1E3B` | Text (deep plum-black, not pure black) |
| `--ink-2` | `#5E5470` | Secondary text |
| `--line` | `#F0E3C4` | Borders, dividers |
| `--good` | `#1FB57A` / bg `#DDF7EC` | "Open now" chip |
| `--warn` | `#C27A00` / bg `#FFF0C9` | "Closed" / "Opens 7 am" chip |

- Text on yellow is always `--ink`. White text is used only on coral, grape and leaf, and must reach WCAG AA contrast. Darken a shade where needed.
- No dark mode in v1. The site is a "sunny" brand. Respect `color-scheme: light`.

### 4.3 Typography
- Display: **Fredoka 700**. H1 is 44–56px on desktop and 34px on mobile, line-height 1.05, `text-wrap: balance`.
- Section titles: Fredoka 600, 28–32px.
- Body: **Nunito 400** at 16–17px, line-height 1.55. Labels and chips use Nunito 800 at 13px.
- Never go below 13px.

### 4.4 Map styling
After the OpenFreeMap style loads, walk `map.getStyle().layers` and recolour defensively by matching layer ids. Never assume an id exists.
- `background` → `#FFF6DF` (warm cream land)
- fill layers whose id contains `water` → `--sky` at about 70% lightness (`#BDE8FF`), with line layers `waterway*` → `#8FD6FF`
- fill layers whose id contains `park`, `grass`, `wood` or `forest` → `#CFF2C9` / `#B5E8AE`
- `building*` → `#F6E7C8`
- Road casings stay neutral. Major roads get a soft yellow tint (`#FFE08A`).
- Labels keep the style's default font. Do not request extra glyphs.

Keep street names readable. Recolouring must never hide labels.

### 4.5 Pins ("stickers")
- HTML markers (`maplibregl.Marker` with a custom element), not a symbol layer. This makes the sticker styling easy. There are about 45 markers, so performance is fine.
- Shape: a 34px circle with a 3px white border, a soft drop shadow (`0 3px 0 rgba(42,30,59,.18)`), and a white paw glyph (inline SVG) in the middle.
  - Off-leash: coral, 38px when the area is 8 ha or more.
  - Seasonal rink: grape, with a small "R" badge.
  - On-leash: leaf green, 30px.
- Each pin has a fixed random tilt between −6° and +6° (seeded by its id so it never changes), which straightens on hover or selection.
- Selected pin: scales to 1.2, gets a 6px halo ring in its own colour at 30% opacity, and moves to the top z-index.
- Clustering is not needed at this density. If pins overlap at zoom ≤ 10, that is acceptable.

### 4.6 Playful details (keep them tasteful)
- A small bouncing tennis ball (SVG) in the hero, animated with CSS. It stops under `prefers-reduced-motion`.
- A dotted paw-print trail as the section divider (inline SVG, repeated).
- Buttons are pill-shaped. When pressed they move down 2px and lose their shadow, like squishy rubber.
- Empty state: a friendly line ("No parks match. Your pup is judging you.") and a "Clear filters" button.

### 4.7 Layout

**Desktop (≥ 960px):**
```
┌───────────────────────────────────────────────────────────┐
│ Header: paw logo · Leashline · Map  Rules  Rinks  About │ [Near me] │
├───────────────────────────────────────────────────────────┤
│ Hero (yellow band, ~220px): H1 + one line + 3 stat stickers│
├──────────────┬────────────────────────────────────────────┤
│ Sidebar 380px│  MAP (fills the rest, height: calc(100vh -   │
│ search       │  header), min 560px)                         │
│ type tabs    │  controls top-right: zoom, locate, fit city  │
│ filter chips │  legend bottom-left (sticker style)          │
│ cards (scroll│                                              │
│ detail panel │                                              │
├──────────────┴────────────────────────────────────────────┤
│ Off-leash rules (6 icon cards in a grid)                  │
│ Seasonal rinks explainer + table of the 9 rinks           │
│ About the data · credits · last-checked date              │
│ Footer                                                    │
└───────────────────────────────────────────────────────────┘
```
- The hero collapses to a slim band after the user scrolls into the map. Optional, so only add it if it is cheap.

**Mobile (< 960px):**
- Header: logo plus a "Near me" icon button. Nav goes behind a menu button.
- Hero shrinks to its H1 and stats.
- The map is 62vh.
- Below the map is a **bottom sheet** list with a drag handle and three snap points: peek (just a count plus the search bar), half, and full. Tapping a pin opens the sheet at half height with that park's detail.
- Every tap target is at least 44px. Inputs use 16px text so iOS doesn't zoom.

---

## 5. Data

### 5.1 `data/<city>.json` schema

```jsonc
{
  "updated": "2026-12-10",
  "source": "City of Winnipeg off-leash dog areas page + 2018 Off-Leash Dog Areas Master Plan",
  "places": [
    {
      "id": "kilcona",                 // stable slug, used for favourites + URL hash
      "name": "Kilcona Park",
      "type": "off",                   // "off" | "rink" | "on"
      "lat": 49.9268, "lon": -97.0275, // hand-placed start point; may be refined by OSM (§5.3)
      "address": "1229 Springfield Rd",
      "area": "North Kildonan",
      "hectares": 48.78,               // optional
      "fenced": false,                 // true | false | "puppy" (fenced puppy pen only)
      "lit": false,
      "small_dog_area": false,
      "osm_name": "Kil-Cona Park",     // optional regex/name to match an OSM polygon
      "notes": "Biggest off-leash area in the city: the hill east of the parking lot..."
    }
  ]
}
```

New optional place fields (`hours`, `closed`, `restrictions`, `position_source`, `fenced: "partial"`) are in §13.3 and §13.4.

Each city also has an entry in the `data/cities.json` list:

```jsonc
{
  "id": "winnipeg",                          // names the places file: data/winnipeg.json
  "name": "Winnipeg",
  "timezone": "America/Winnipeg",
  "center": [-97.1384, 49.8951],             // [lon, lat], where the map starts
  "bounds": [[-97.50, 49.60], [-96.80, 50.10]], // [[west, south], [east, north]]
  "default_hours": [{ "open": [["07:00", "23:00"]] }], // off-leash areas; same shape as "hours" (§13.4)
  "rink_season": { "from": "04-01", "to": "11-30" },   // rinks without their own hours
  "copy": { "title": "…", "heading": "…", "disclaimer": "…" }, // plain strings, placed by js/city.js
  "rules": ["…"],                            // one per rule card, six in all
  "official_page": { "text": "…", "href": "…" },
  "sources": [{ "text": "…", "href": "…" }], // href is optional
  "attribution": [{ "text": "…", "href": "…" }]
}
```

`index.html` holds the Winnipeg copy too, so the page reads correctly before the data loads. Change both together; a test compares them.

Rules for the places files:
- `lat`/`lon` come from the City of Winnipeg open data (Park Asset Inventory, Parks and Open Space, and Addresses for Transcona and The Forks), except Charleswood and Harte Trail, which come from OpenStreetMap. Places with `"approx": true` were placed by hand and are not confirmed. The owner should check each one against the live map once, then mark it with `"verified": true`.
- Keep `notes` factual. Only include things the City says, or things that are plainly true of the park.

### 5.2 Seed data (use exactly this, then refine)

**Off-leash areas (type `off`):**

| id | Name | Address | lat, lon (approx) | ha | Fenced | Notes |
|---|---|---|---|---|---|---|
| bonnycastle | Bonnycastle Park (Downtown Dog Park) | 260 Assiniboine Ave | 49.88574, -97.13641 | 0.12 | yes | Fully fenced, dog-grade artificial turf, **lit**, benches, waste bins, bottle-refill fountain in summer. On the Assiniboine Riverwalk. |
| bourkevale | Bourkevale Park | 100 Ferry Rd | 49.87384, -97.22091 | | no | Off-leash area is south of the dike along the riverbank. |
| brenda-leipsic | Brenda Leipsic Park | 100 Hurst Way | 49.84672, -97.17115 | 17 | no | Large open run. |
| bridgwater-trails | Bridgwater Trails Dog Park | 360 Appleford Gate | 49.7892, -97.21201 | 1 | yes | In Shaheed Bhagat Singh Park. Fully fenced, with separate spaces for large and small dogs (`small_dog_area: true`). Opened July 2026. |
| charleswood | Charleswood Dog Park | Grant Ave at Haney St (SW corner) | 49.85713, -97.26727 | 8.22 | no | Former golf course. Multi-use: shared with skiers, snowshoers, walkers, runners, cyclists. |
| kilcona | Kilcona Park | 1229 Springfield Rd | 49.93528, -97.03078 | 48.78 | no | Park off the McIvor entrance. Off-leash on the hill east of the parking lot, bounded by water N/E/S. Leash required past the bridge or west of the hill. Athletic fields and service-yard road are off limits. |
| kings | King's Park | 198 King's Dr | 49.79704, -97.12043 | 4.41 | no | Off-leash area is NE of the retention pond. Multi-use. |
| little-mountain | Little Mountain Park | 64093 Klimpke Rd, RM of Rosser | 49.95835, -97.25123 | 8.42 | no | NW corner of the park at Klimpke Rd & Farmer Ave. Summer parking at the Klimpke Rd lot (west side). Multi-use. |
| maple-grove | Maple Grove Park | 100 Frobisher Rd | 49.79468, -97.1279 | 12.92 | puppy | Enter by the Fields for Fido kiosk; use only the area directly north of it and stay on the path. Fenced puppy pen. Sports fields nearby. |
| mazenod | Mazenod Park | 130 Mazenod Rd | 49.881, -97.04746 | 6 | no | Surrounds the retention pond, bounded by Mazenod Rd, Camiel Sys St and Beghin St. |
| devonshire | Devonshire Village Dog Park (Sir Wilfrid Laurier Park) | 70 Cal Gardner Dr | 49.89897, -97.04943 | | no | |
| sturgeon-silver | Sturgeon Rd & Silver Ave Dog Park | NE corner Sturgeon Rd & Murray Park Rd | 49.89612, -97.27605 | 4.03 | no | Use the northeast area. |
| transcona | Transcona Dog Park | 300 Transcona Blvd | 49.90077, -97.03484 | | no | Separate small-dog and large-dog areas (`small_dog_area: true`). |
| westview | Westview Park | 1 Midland St (Midland & Saskatchewan Ave) | 49.90388, -97.19237 | 4 | no | The entire park is off-leash. Multi-use; hill with city views. |
| whyte-ridge | Whyte Ridge Dog Park | 145 Cloverwood Rd (Whyte Ridge CC) | 49.81532, -97.21485 | | yes | Opened July 2025, replacing the old seasonal rink run. |
| woodsworth | Woodsworth Park | 1850 Hekla Ave | 49.93059, -97.20331 | | no | Turn west on Hekla off Keewatin St; the area is north of the parking lot. |

**Seasonal off-leash rinks (type `rink`, open April–November, fenced):**

| id | Name | Address | lat, lon (approx) |
|---|---|---|---|
| bronx-park | Bronx Park CC | 720 Henderson Hwy | 49.92722, -97.10699 |
| valley-gardens | Civic Park / Valley Gardens CC | 218 Antrim Rd | 49.91928, -97.07077 |
| fort-garry-hobson | Fort Garry CC: Gary Hobson Site (north rink) | 880 Oakenwald Ave | 49.84247, -97.14818 |
| fort-garry-victoria | Fort Garry CC: Victoria Site (south rink) | 80 Derek St | 49.84694, -97.15853 |
| norberry | Norberry Glen-Lee CC | 26 Molgat Ave | 49.84402, -97.11512 |
| norwood | Norwood CC | 87 Walmer St | 49.87964, -97.12837 |
| ryerson | South Winnipeg CC: Ryerson Site | 577 Dalhousie Dr | 49.78422, -97.1469 |
| waverley-heights | South Winnipeg CC: Waverley Heights Site | 1885 Chancellor Dr | 49.80977, -97.16063 |
| winakwa | Winakwa CC | 980 Winakwa Rd | 49.8631, -97.07376 |

Rink note (shown on every rink): *"Run by the community centre inside the outdoor hockey rink when there is no ice. Open April through November. Call the centre for hours, closures and private bookings."*

**On-leash walking parks (type `on`):**

| id | Name | Access / address | lat, lon (approx) | Notes |
|---|---|---|---|---|
| assiniboine-park | Assiniboine Park | 55 Pavilion Cres | 49.87094, -97.23461 | Paved paths, duck pond, river trail. Leash required. Only service animals in the Zoo, Pavilion and conservatory. |
| assiniboine-forest | Assiniboine Forest | Chalfont Rd at Grant Ave | 49.85111, -97.24188 | Forest trail to Eve Werier Pond and the deer-viewing platform. Deer and foxes are common. |
| the-forks | The Forks & Riverwalk | 1 Forks Market Rd | 49.88706, -97.13129 | Riverside paths linking to the Assiniboine Riverwalk and the Bonnycastle dog park. |
| kildonan-park | Kildonan Park | 2015 Main St | 49.94352, -97.10298 | Shady riverside loops along the Red. |
| st-vital-park | St. Vital Park | 190 River Rd | 49.82883, -97.14134 | Duck pond, riverbank trails, flat loop. |
| bois-des-esprits | Bois-des-Esprits | Shorehill Dr at Royalwood Dr | 49.8283, -97.0809 | Forest trails along the Seine, with carved tree sculptures. |
| seine-greenway | Seine River Greenway | Marion St access | 49.88244, -97.10503 | Long trail ribbon along the Seine. |
| omands-creek | Omand's Creek Park | off Raleigh / Wolseley Ave W | 49.87981, -97.19274 | Creek path with the "Fish Bridge"; connects north to Westview. |
| sturgeon-creek | Sturgeon Creek Park | 62 Lonsdale Dr | 49.8801, -97.27734 | Shaded creek trail, footbridges. |
| bruce-park | Bruce Park | 1966 Portage Ave | 49.87646, -97.22566 | |
| harte-trail | Harte Trail | Shaftesbury Blvd access | 49.84561, -97.23259 | Packed-gravel rail trail west through Charleswood. |
| crescent-drive | Crescent Drive Park | 781 Crescent Dr | 49.835, -97.13586 | Quiet riverbank paths. |
| churchill-drive | Churchill Drive Park | Churchill Dr at Hay St | 49.85958, -97.11955 | Riverside path around the Riverview bend. |
| bunns-creek | Bunn's Creek Centennial Park | Rothesay St access | 49.9496, -97.05911 | Creek valley trail, footbridges, woods. |
| frasers-grove | Fraser's Grove Park | east bank of the Red | 49.93794, -97.10273 | Riverbank woods across from Kildonan Park. |
| munson-wellington | Munson Park & Wellington Crescent | Wellington Cres at Cambridge St | 49.87463, -97.15945 | Elm-lined street walk along the Assiniboine. |
| vimy-ridge | Vimy Ridge Memorial Park | Canora St at Portage Ave | 49.88506, -97.1672 | Wolseley neighbourhood park. |
| henteleff | Henteleff Park | 1271 St. Mary's Rd | 49.80789, -97.12189 | Riverbank forest and prairie trails. |
| stephen-juba | Stephen Juba Park & Waterfront Dr | Waterfront Dr | 49.89707, -97.1328 | Riverside path north from The Forks. |
| kilcona-trails | Kilcona Park trails (on-leash part) | 1229 Springfield Rd | 49.93149, -97.02079 | Paved loop around the ponds; leash required outside the off-leash hill. |

### 5.3 Making pins street-accurate (`osm.js`)

On first load, and again whenever the cache is older than 7 days:

1. Run one Overpass query for the Winnipeg bounding box `(49.70,-97.40,50.03,-96.90)`:
   ```
   [out:json][timeout:25];
   (
     nwr["leisure"="dog_park"](49.70,-97.40,50.03,-96.90);
     wr["leisure"~"^(park|nature_reserve)$"]["name"~"<names joined with |, regex-escaped>"](49.70,-97.40,50.03,-96.90);
   );
   out geom;
   ```
   Build the name list from every `osm_name`, falling back to `name`.
2. Convert the result to GeoJSON:
   - A way becomes a Polygon if it is closed, otherwise a LineString, which you ignore.
   - A relation is a multipolygon. Stitch its `outer` member ways into rings by matching endpoints, and use `inner` members as holes. Write a small stitcher; there's no need for a library.
   - A node becomes a Point (some dog parks are mapped only as points).
3. **Snap off-leash pins.** For each `off` place, find the nearest `leisure=dog_park` feature whose centroid is within **1.2 km** of the seed coordinate. If one is found, move the pin to the centroid of that polygon's largest ring (or to the node), and attach the polygon as the place's boundary.
4. **Snap on-leash pins.** For each `on` place with a name match within **2 km**, move the pin to the centroid and attach the outline.
5. **Never move a pin further than those limits.** If there is no match, keep the seed coordinate and set `approx: true`. The UI then shows a small "approximate location" note.
6. Cache the processed result (the snapped coordinates plus simplified polygons, rounded to 5 decimals) in `localStorage` under `leashline.osm.v1` with a timestamp. The site must work fully with no Overpass response: Overpass is an enhancement.
7. Add a dev-only script, `npm run snapshot` (a Node script in `/scripts/snapshot-osm.mjs`), that runs the same query and writes `data/osm-snapshot.json`. If that file exists, the site loads it first. This means production does not depend on Overpass uptime. **Recommended for launch.**

### 5.4 Map layers built from OSM
- `offleash-fill`: coral `#FF6B57` at 22% opacity, plus a dashed line (`line-dasharray [2,1.5]`, width 2) in coral.
- `onleash-fill`: leaf green at 12%, plus a thin solid outline.
- These are only visible at zoom ≥ 12. Below that, show only pins.
- They respect the same filters as the list.

---

## 6. Features

### 6.1 Filters and search (sidebar / bottom sheet)
- **Type tabs:** All · Off-leash · On-leash. "Off-leash" includes rinks.
- **Chips (toggles):** Seasonal rinks (default on) · Fenced only · Big runs (≥ 4 ha) · Small-dog area · Open now · ★ Saved.
- **Search:** filters by name, address and area as you type. Case- and accent-insensitive.
- **Sorting:** by distance when the user has a location, otherwise by type (off, then rink, then on) and then by name.
- The result count updates live, e.g. "12 places · 9 off-leash".
- Filter state persists in `localStorage` (`leashline.prefs.v1`).

### 6.2 Cards
Each card shows: a coloured badge, the name, "type · area", a distance plus walk time on the right, and chips: open status · Fenced / Puppy pen · Lit · size in ha · Small-dog area · Saved. Hovering a card highlights its pin. Clicking a card selects it and flies the map to the park (`flyTo`, zoom 15, about 600 ms; instant under reduced motion).

### 6.3 Detail panel
Opens in the sidebar on desktop and the sheet on mobile, and also as a compact MapLibre popup on the pin.
- Name, address, area.
- 3 stat tiles: **Leash rule** (Off-leash 7 am–11 pm / Apr–Nov rink / Leash required), **Size** (ha or Fenced/Open), **Distance** (km and minutes).
- Notes paragraph.
- A boundary reminder for off-leash and rink places: "Leash on outside the posted boundary. Keep a leash in hand inside it."
- "Approximate location" note when `approx: true`.
- Buttons:
  - **Directions** (primary, yellow): `https://www.google.com/maps/dir/?api=1&destination={lat},{lon}&travelmode=walking`, plus `&origin={lat},{lon}` when the user location is known. Opens in a new tab.
  - **☆ Save / ★ Saved:** a toggle stored in `localStorage` (`leashline.favs.v1`).
  - **Share:** uses `navigator.share` if available, otherwise copies the URL with `#park-{id}` to the clipboard and shows a toast.
- Deep link: loading `/#park-kilcona` selects that park and flies to it.

### 6.4 Location
- **Near me:** uses `navigator.geolocation.getCurrentPosition`. Show a pulsing blue "you" dot and sort by distance. If permission is denied, show a toast: "No location? Tap 'Set my spot' and tap the map."
- **Set my spot:** a toggle mode. The next map click sets the user location, and the cursor becomes a crosshair while the mode is armed. The spot is stored in `localStorage` so it survives reloads, with a "Clear" link.
- **Distance:** use a Haversine straight line × 1.3 for streets. Walk time is at 5 km/h. If that is over 60 min, show drive time instead (at 40 km/h, plus 3 min).

### 6.5 Open / closed logic (`geo.js`)
- Always use the **city's** time zone (`timezone` in `data/cities.json`) via `Intl.DateTimeFormat`, never the device's offset.
- A place with `closed` is never open: "Closed: {reason}". Otherwise its own `hours` come first (§13.4).
- `off`: the city's `default_hours`. In Winnipeg that is 07:00 to 23:00, so the chip reads "Open till 11 pm" or "Opens 7 am". With no hours for today: "Check posted hours", and not open.
- `rink`: in season during the city's `rink_season`, April to November in Winnipeg ("In season"), otherwise "Closed until April". In December, every rink shows closed.
- `on`: no chip, unless the place has its own `hours` or is `closed`.
- Re-evaluate every 60 s.

### 6.6 Content sections below the map
1. **Off-leash rules.** 6 sticker cards with simple icons:
   - Off-leash only in designated areas. Elsewhere, leash on or you can be fined.
   - Stay present and keep your dog in view; it must respond to voice control.
   - Leash in hand at all times, even off-leash.
   - No aggressive dogs, and no females in heat.
   - Pick up all poop, and fill any holes your dog digs.
   - Hours are 7 am–11 pm unless posted. Areas are unlit and unfenced unless noted.

   Link to the City's official page, and mention 311 for questions.
2. **Seasonal rinks.** A short explainer plus a table of all 9 rinks (name, address, "Directions" link). Use a stacked layout on mobile.
3. **About the data.** Sources (City of Winnipeg off-leash areas page; 2018 Off-Leash Dog Areas Master Plan for sizes; OpenStreetMap contributors for streets and boundaries; OpenFreeMap for tiles), the "last checked" date from the city's places file, and a "Spot something wrong?" mailto/issue link.
4. **Footer:** © OpenStreetMap contributors, OpenFreeMap, and a "Not an official City of Winnipeg site" disclaimer.

### 6.7 Map controls
- Top-right: zoom +/−, **Locate me**, **Fit city** (bounds of all places plus padding, accounting for the sidebar width on desktop).
- Bottom-left: a sticker-style legend (Off-leash · Seasonal rink · On-leash) that also works as quick type toggles.
- MapLibre attribution control: compact, bottom-right. It is required and must stay.
- Scroll-zoom is on for desktop. On mobile, use cooperative gestures (`cooperativeGestures: true`) so the page still scrolls past the map.

---

## 7. Accessibility
- All pins are focusable buttons with `aria-label="{name}, {type}"`. Enter or Space selects.
- The list is a real `<ul>` of `<button>` cards. The detail panel has `aria-live="polite"`.
- Colour is never the only signal: each type has a different letter or icon on its pin plus a text label in its card.
- Focus rings are visible (3px `--ink` outline with a 2px offset).
- `prefers-reduced-motion` turns off the bouncing ball, the pin tilt animation and `flyTo` easing.
- All text meets WCAG AA. Check white-on-coral and adjust the coral to `#F2553F` for button text if needed.

## 8. SEO and sharing
- `<title>Leashline: Winnipeg off-leash dog parks & dog walks map</title>`
- A meta description, Open Graph and Twitter card tags, and `img/og-image.png` (yellow background, paw stickers, the title).
- JSON-LD `ItemList` of the off-leash areas (`Park` type with name, address and geo).
- `robots.txt` and `sitemap.xml` (single URL).

## 9. Error handling
- Map style fails: use the raster fallback (§2) and show a toast.
- Overpass fails or times out (25 s): stay silent, keep the seed pins and mark them `approx`. Retry on the next visit.
- localStorage is unavailable: everything still works without persistence.
- Geolocation is denied or unavailable: show the toast from §6.4.

---

## 10. Build phases (do these in order, and commit after each)

1. **Shell and design system.** Build `index.html`, `style.css` tokens, the header, the hero, the empty map container, and the sections below the map with real copy. Mobile layout and bottom sheet (static for now).
2. **Data, list and filters.** Write `data/winnipeg.json` with the seed data from §5.2, then add the cards, tabs, chips, search, sorting, open/closed chips and the detail panel. Everything works without the map.
3. **Map.** Add MapLibre with OpenFreeMap liberty, the recolour pass (§4.4), sticker markers, select/fly sync between list and map, controls, the legend, and the raster fallback.
   **Phase 3b. Cities (next, before phase 4).** Make the site work for more than one city, then add Vancouver and Toronto. See §13. It comes before phases 4 to 6 so that distances, boundaries, deep links and SEO are built once, for every city.
   **Phases 3c to 3f. React, then logins, reviews and photos (after Toronto, before phase 4).** See §14. The React move comes before phases 4 to 6 so that location, boundaries and deep links are not built twice.
4. **Location.** Near me, Set my spot, distance sorting, and Directions links with origin.
5. **OSM boundaries and snapping.** Write `osm.js`, the cache, the boundary layers, the `approx` flag, and the snapshot script.
6. **Polish.** Bottom-sheet drag with snap points, deep links, Share, favourites, the reduced-motion pass, accessibility pass, SEO tags, OG image, favicon.
7. **Docs.** README covering a local run (`npx serve .`), deploys to GitHub Pages and Azure Static Web Apps (with a sample `staticwebapp.config.json`), how to edit `data/winnipeg.json`, and how to refresh the OSM snapshot.

## 11. Definition of done
- [ ] Streets, paths, water and park shapes show from OpenStreetMap at every zoom level from 10 to 18.
- [ ] All 16 off-leash areas, 9 rinks and 19 on-leash parks appear as pins and cards.
- [ ] At least 12 of the 16 off-leash pins snap to an OSM `dog_park` boundary, or are hand-verified (`verified: true`). Transcona must be checked by hand.
- [ ] The filters, search, open-now chip and saved list all work, and persist across reloads.
- [ ] Near me works on iPhone Safari and Android Chrome. Set my spot works on desktop.
- [ ] Directions opens Google Maps in walking mode to the right place.
- [ ] `/#park-westview` opens straight to Westview.
- [ ] Lighthouse mobile: Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95.
- [ ] No layout breaks at 360px, 768px, 1024px or 1440px widths.
- [ ] The site works with Overpass blocked (pins fall back, nothing errors).
- [ ] Attribution for OpenStreetMap and OpenFreeMap is visible.

## 12. Facts to keep correct (from the City of Winnipeg)
- Off-leash areas are open 7 a.m. to 11 p.m. or as posted, have no lighting unless noted, and are not fenced unless noted.
- Dogs may be off-leash only on the owner's property, on private property with permission, or in a City off-leash area. Elsewhere, Animal Services can issue a fine.
- In off-leash areas: owners must be present and in view, dogs must be under voice control, owners must have a leash in hand, aggressive dogs and females in heat are not allowed, holes must be filled, and all feces picked up.
- Community-centre rink runs are seasonal, April through November.
- Source: https://legacy.winnipeg.ca/publicworks/parks/off-leash-dog-areas-locations.stm. Re-check this page before launch, because the City adds sites over time (Whyte Ridge was added in July 2025).

## 13. Phase 3b: Vancouver and Toronto

A visitor picks a city and gets the same map, list and filters for it. Winnipeg stays the default and must not lose anything.

Build it as three changes, in this order:

1. **City support**, with Winnipeg as the only city. Nothing a visitor sees changes, except that open status can now follow each place's own hours.
2. **Vancouver**, plus the city picker.
3. **Toronto.**

### 13.1 Scope
- Vancouver and Toronto start with **off-leash areas only**, inside the city limits. Their on-leash parks are a later, hand-picked list, as Winnipeg's was.
- Winnipeg's seasonal rinks have no known equivalent there. A city with no places of a type hides that type's tab, chip, legend entry and page section.
- Not included: nearby cities (Burnaby, Mississauga), or showing several cities on one map.

### 13.2 Where the facts and pins come from
Nobody on the project can visit these parks, so every fact comes from a published source. Use the first source that has it:

1. **The city itself:** its off-leash page for names, hours, fencing and restrictions, and its open data for positions.
2. **OpenStreetMap** `leisure=dog_park` features, for positions the city doesn't publish.
3. **Google Maps, by eye only,** to settle a disagreement. Do not copy its coordinates, names or hours into the data. The [Google Maps Platform terms](https://cloud.google.com/maps-platform/terms) (3.2.3) bar storing its content outside its services and using it with a non-Google map, and our map is OpenStreetMap. The Directions button is only a link, so it stays.

Rules:
- Each place records `"position_source": "city"` or `"osm"`.
- Compare the city's position with OpenStreetMap's. If they are more than 250 m apart, or only an address was found, set `approx: true` and list the place in the pull request.
- Missing facts stay missing. Never guess fencing or hours.
- Only the owner sets `verified: true`. In these cities it is not required for launch.

| | Vancouver | Toronto |
|---|---|---|
| Off-leash areas | 42 parks listed on the city page; some hold two or three areas | 81, per the city's 2025 strategy |
| Facts | [Dog off-leash areas](https://vancouver.ca/parks-recreation-culture/dog-off-leash-areas.aspx) lists address, hours, fencing and restrictions for each park | [Dogs Off-Leash Areas](https://www.toronto.ca/community-people/animals-pets/pets-in-the-city/dog-off-leash-areas/) has the rules, and shows the areas on a map tool |
| Positions | City open data portal (`opendata.vancouver.ca`) | City open data portal (`open.toronto.ca`). The [off-leash areas dataset](https://open.toronto.ca/dataset/off-leash-areas/) is marked "Retired", so find its replacement first |
| Time zone | `America/Vancouver` | `America/Toronto` |

Checked on 2026-12-24. Not checked yet: whether each open data portal has positions for every area, and the licence wording each city wants credited. Settle both at the start of that city's change. If Toronto has no usable per-area hours, launch it with hours unknown (§13.4).

### 13.3 Data
- `data/cities.json` holds one entry per city: `id`, `name`, `timezone`, `center`, `bounds` (used by the map, the Overpass query and the data check), `default_hours`, source links, attribution, and the rules copy.
- Places move to one file per city: `data/winnipeg.json` (today's `parks.json`), `data/vancouver.json`, `data/toronto.json`. The page loads only the chosen city's file.
- Place ids are unique across all cities, so saved places keep working under `leashline.favs.v1`.
- New optional place fields: `position_source`, `hours`, `restrictions` (short text, for example "No dogs within 5 m of the playground"), and `closed` (the reason, when temporarily closed). `fenced` can also be `"partial"`.
- A park whose areas have different hours or fencing gets one entry per area, for example "New Brighton Park: beach".
- `factory/checks.sh` checks every city file, using that city's bounds.

### 13.4 Hours
Winnipeg has one rule for every off-leash area. Vancouver's hours are different for each park: many close in the middle of the day, and some change with the season. The fixed 7 am to 11 pm rule in `geo.js` would tell people a park is open when it isn't.

```jsonc
// Hadden Park: split hours from May to September, all day otherwise
"hours": [
  { "from": "05-01", "to": "09-30", "open": [["06:00", "10:00"], ["17:00", "22:00"]] },
  { "from": "10-01", "to": "04-30", "open": [["06:00", "22:00"]] }
]
```

- Status uses the place's `hours`, then the city's `default_hours`. With neither, it is unknown: the chip reads "Check posted hours" and "Open now" leaves the place out.
- Labels come from the data: "Open till 10 am", "Opens 5 pm". The Leash rule tile shows the same hours.
- A `closed` place is never open and says why.
- Where a season ends on a moving date (Killarney Park uses Labour Day), use the shorter hours for the days in doubt.
- Always use the **city's** time zone, not the visitor's. British Columbia stopped changing its clocks in 2026 and stays at UTC-7, so don't write a winter offset of UTC-8 into code or tests.

### 13.5 What visitors see
- A **city picker** in the header: a native `<select>`, at least 44px tall, that works at 360px.
- The address holds the city: `?city=vancouver`. Without it, use the last city chosen, then Winnipeg. An unknown city falls back to Winnipeg. Never guess from the visitor's location.
- Links to a place carry both: `?city=vancouver#park-hadden-park`.
- Changing city reloads the list, fits the map to that city, and clears the search and the open place. Filters stay.
- The H1, stats, page title, rules, sources and "Not an official City of … site" disclaimer all follow the city. All three cities' disclaimers name the right city.

### 13.6 Rules that differ by city
Take the wording from the city's page, and check it again before launch.
- **Vancouver:** leash no longer than 2.5 m; at most 3 dogs per handler; dogs only on beaches with an off-leash area; fines from $250 to $10,000.
- **Toronto:** a fine of up to $615 for a dog off-leash elsewhere; walkers with four to six dogs need a City permit; small-dog areas are for dogs up to 20 lb and 12 inches at the shoulder; no dogs on swimming beaches except November 1 to March 31.

### 13.7 Done when
- [ ] Winnipeg shows the same places, hours and rules as before.
- [ ] Every off-leash area on Vancouver's page, and in Toronto's current list, is a card and a pin, or is named in the pull request with the reason it was left out.
- [ ] No position comes from Google, and every place outside Winnipeg has a `position_source`.
- [ ] Tests cover split hours, seasonal hours, unknown hours, a closed place, and a visitor in a different time zone from the city.
- [ ] `?city=toronto` opens Toronto, and Back returns to the previous city.
- [ ] Each city's source is credited as its licence asks, next to OpenStreetMap and OpenFreeMap.
- [ ] No sideways scroll at 360px with the city picker.

---

## 14. Phases 3c to 3f: React, logins, reviews and photos

Visitors can sign in, rate and review a place, and add photos. Anyone can still browse and read without an account. This starts after Toronto (§13) is merged.

### 14.1 Order
Each phase is one or more pull requests. Every merge to `main` goes live, so each one must leave the site fully working.

- **3c. React.** Same site, new code. See §14.2.
- **3d. Login.** Supabase; sign-in with Google, Facebook and Apple; a nickname, account deletion and a privacy page. The sign-in button stays hidden on the live site until 3e.
- **3e. Reviews.** Stars, text, averages on cards, a report button and hiding. Login and reviews go live together.
- **3f. Photos.** Upload, resizing, the approval queue and a photo strip on each place.

### 14.2 Phase 3c: the React move
- React with Vite, in plain JavaScript (`.jsx`). Exact versions in `package.json`, with `package-lock.json` committed. No other framework, router, state library or CSS library.
- **Visitors see no difference:** same layout, copy, filters, map, keyboard behaviour, addresses (`?city=`) and saved places (same `localStorage` keys) in every city.
- Code moves to `src/`: `src/main.jsx`, components in `src/components/`, and logic modules without React in `src/lib/`. `geo.js` and the filter logic move without behaviour changes. `css/style.css` keeps its rules and tokens.
- `data/` stays where it is, so its checks and history carry on. The app imports the city list, and loads only the chosen city's file.
- MapLibre comes from npm at the version `index.html` pins today, and loads after the list so the list never waits for it.
- The static page title, description, attribution and disclaimer for Winnipeg stay in the built `index.html`.
- Tests: logic keeps Node's runner (`tests/*.test.mjs`). Component tests use Vitest (`tests/*.test.jsx`), which must not pick up the `.mjs` files.
- `npm run build` writes `dist/`, which is not committed. The site lives under `/doggy-walk/`, so Vite's `base` is `/doggy-walk/`.
- **Publishing:** a GitHub Actions workflow builds and deploys to GitHub Pages on each push to `main`. GitHub Pages serves the repository's files directly today, and unbuilt React files would show a blank page. So the owner switches Pages' source to "GitHub Actions" just before merging this pull request.

Done when:
- [ ] Every existing test passes, or is replaced by one that checks the same behaviour.
- [ ] Winnipeg, Vancouver and Toronto look and work as before at 360px and 1280px, compared with the live site.
- [ ] The list shows before the map, and still works when the map fails.
- [ ] Saved places and filters from before the move are still there after it.
- [ ] The built site works when served under `/doggy-walk/`.

### 14.3 Backend: Supabase
- One Supabase project in Canada (Central) holds login, the Postgres database and photo storage. The browser talks to it directly; there is no server of our own.
- **Place facts stay in `data/`.** The database holds only what visitors write, plus a `places` table of city and place ids so a review can't point at a place that doesn't exist.
- If Supabase is down or paused, the map, list and filters still work. Reviews show a short message instead.
- Table changes are migration files in `supabase/migrations/`.

| Table | Holds | Who can read | Who can change |
|---|---|---|---|
| `profiles` | Nickname, moderator flag | Everyone sees nicknames only | The owner, except the moderator flag |
| `places` | City and place id, copied from `data/` | Everyone | Only a release |
| `reviews` | Stars, text, place, author, hidden flag | Everyone, unless hidden | The author; moderators can hide |
| `photos` | File path, review, status | Everyone once approved; the author before that | The author adds or deletes; moderators approve |
| `reports` | What was reported and why | Moderators | Any signed-in visitor can add one |

- The database enforces these rules (row level security on every table), not the page. Automated tests try to break each one.

### 14.4 What visitors can do
- **Sign in** with Google, Facebook or Apple. They pick a nickname first; the name and email from those accounts are never shown.
  - A provider's button shows only once its credentials are set up, so one that is waiting for approval doesn't hold up the others.
  - Ask Google and Facebook for the basic profile and email only. Facebook lets the public in only after the app is live, which needs a privacy page address and may need its App Review.
  - Apple's web sign-in key must be renewed every 6 months, or Apple sign-in stops. Write the steps in the README and set a reminder.
- **Review** a place once, with 1 to 5 stars and text. They can edit or delete it.
- **Add up to 4 photos** to a review. The browser shrinks each to about 400 KB and re-saves it, which drops the hidden location. Photos show only after a moderator approves them.
- **Report** a review or photo.
- **Delete their account**, which removes their reviews and photos.
- Reviews come only from Leashline visitors. Never copy reviews, ratings or photos from Google Maps.
- Each account has a daily posting limit.
