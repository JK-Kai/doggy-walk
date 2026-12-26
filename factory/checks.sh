#!/usr/bin/env bash
# The factory's gate for Leashline. It runs in a job's worktree; exit 0 only when the branch is
# fit to review. Every check skips cleanly until the files it checks exist, so the gate grows
# with the build phases in plan.md §10. Needs: bash, git, python3, node (22.12+), and npm
# once there is a package.json.
set -uo pipefail

fail=0
step() { printf '\n== %s\n' "$1"; }
bad()  { printf 'FAIL: %s\n' "$1"; fail=1; }

# Tracked and new files only (respects .gitignore; skips factory runtime state).
files() { git ls-files --cached --others --exclude-standard -- "$@" | grep -v '^factory/' || true; }

# ---------------------------------------------------------------------------
step "JSON files parse"
while IFS= read -r f; do
  [ -n "$f" ] || continue
  python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$f" 2>/dev/null || bad "$f is not valid JSON"
done < <(files '*.json')

# ---------------------------------------------------------------------------
step "City data matches the schema (plan.md §5.1, §13.3)"
if [ -f data/cities.json ]; then
  python3 - <<'PY' || fail=1
import json, os, re, sys
errs = []
DAY = r"(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])"
TIME = r"([01]\d|2[0-3]):[0-5]\d"

def matches(pattern, v):
    return isinstance(v, str) and re.fullmatch(pattern, v) is not None

def number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)

def pair(v, ok):
    return isinstance(v, list) and len(v) == 2 and all(ok(x) for x in v)

def text(v):
    return isinstance(v, str) and v.strip() != ""

# [{from?, to?, open: [["HH:MM", "HH:MM"], ...]}], with periods in order and not overlapping.
def hours_ok(v):
    if not isinstance(v, list) or not v:
        return False
    for r in v:
        if not isinstance(r, dict) or not isinstance(r.get("open"), list):
            return False
        if ("from" in r or "to" in r) and not (matches(DAY, r.get("from")) and matches(DAY, r.get("to"))):
            return False
        last = "00:00"
        for o in r["open"]:
            if not pair(o, lambda x: isinstance(x, str)):
                return False
            if not (matches(TIME, o[0]) and matches(TIME + "|24:00", o[1]) and last <= o[0] < o[1]):
                return False
            last = o[1]
    return True

cities = json.load(open("data/cities.json"))
if not isinstance(cities, list) or not cities:
    errs.append("data/cities.json: must be a non-empty list")
    cities = []
city_ids = set()
seen = {}
for n, city in enumerate(cities):
    cid = city.get("id") if isinstance(city, dict) else None
    if not matches(r"[a-z0-9]+(-[a-z0-9]+)*", cid):
        errs.append("data/cities.json: city %d: id must be a lowercase slug" % n)
        continue
    if cid in city_ids:
        errs.append("data/cities.json: duplicate city id %s" % cid)
        continue
    city_ids.add(cid)
    bounds = city.get("bounds")
    if not pair(bounds, lambda c: pair(c, number)):
        errs.append("data/cities.json: %s: bounds must be [[west, south], [east, north]]" % cid)
        continue
    (west, south), (east, north) = bounds
    if "default_hours" in city and not hours_ok(city["default_hours"]):
        errs.append("data/cities.json: %s: default_hours is not valid" % cid)
    season = city.get("rink_season")
    if "rink_season" in city and not (isinstance(season, dict)
            and matches(DAY, season.get("from")) and matches(DAY, season.get("to"))):
        errs.append("data/cities.json: %s: rink_season needs MM-DD from and to" % cid)
    path = "data/%s.json" % cid
    if not os.path.isfile(path):
        errs.append("%s: missing, but data/cities.json lists %s" % (path, cid))
        continue
    d = json.load(open(path))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d.get("updated", ""))):
        errs.append("%s: 'updated' must be a YYYY-MM-DD date" % path)
    if not d.get("source"):
        errs.append("%s: 'source' is missing" % path)
    places = d.get("places")
    if not isinstance(places, list) or not places:
        errs.append("%s: 'places' must be a non-empty list" % path)
        places = []
    counts = {"off": 0, "rink": 0, "on": 0}
    for i, p in enumerate(places):
        pid = p.get("id", "")
        where = "%s: place %d (%s)" % (path, i, pid or "no id")
        if not matches(r"[a-z0-9]+(-[a-z0-9]+)*", pid):
            errs.append("%s: id must be a lowercase slug" % where)
        elif pid in seen:
            errs.append("%s: duplicate id, already in %s" % (where, seen[pid]))
        else:
            seen[pid] = path
        if not p.get("name"):
            errs.append("%s: name is missing" % where)
        t = p.get("type")
        if t not in counts:
            errs.append("%s: type must be off, rink or on" % where)
        else:
            counts[t] += 1
        lat, lon = p.get("lat"), p.get("lon")
        if not (number(lat) and number(lon) and south <= lat <= north and west <= lon <= east):
            errs.append("%s: lat/lon missing or outside the %s bounds" % (where, cid))
        if "fenced" in p and p["fenced"] not in (True, False, "puppy", "partial"):
            errs.append("%s: fenced must be true, false, \"puppy\" or \"partial\"" % where)
        for k in ("lit", "small_dog_area", "verified", "approx"):
            if k in p and not isinstance(p[k], bool):
                errs.append("%s: %s must be true or false" % (where, k))
        if "hectares" in p and not (number(p["hectares"]) and p["hectares"] > 0):
            errs.append("%s: hectares must be a positive number" % where)
        if "position_source" in p and p["position_source"] not in ("city", "osm"):
            errs.append("%s: position_source must be \"city\" or \"osm\"" % where)
        if "hours" in p and not hours_ok(p["hours"]):
            errs.append("%s: hours is not valid (plan.md §13.4)" % where)
        if "restrictions" in p and not isinstance(p["restrictions"], str):
            errs.append("%s: restrictions must be text" % where)
        if "closed" in p and not text(p["closed"]):
            errs.append("%s: closed must give the reason" % where)
    print("%s: %d off-leash, %d rinks, %d on-leash" % (cid, counts["off"], counts["rink"], counts["on"]))
for e in errs:
    print("FAIL: " + e)
sys.exit(1 if errs else 0)
PY
else
  bad "data/cities.json is missing"
fi

# ---------------------------------------------------------------------------
step "JavaScript parses"
n=0
while IFS= read -r f; do
  [ -n "$f" ] || continue
  n=$((n + 1))
  node --check "$f" 2>&1 | head -5 | sed 's/^/  /' >&2
  [ "${PIPESTATUS[0]}" -eq 0 ] || bad "$f has a syntax error"
done < <(files '*.js' '*.mjs')
echo "$n files checked"

# ---------------------------------------------------------------------------
if [ -f package.json ]; then
  step "npm ci"
  npm ci --no-audit --no-fund || bad "npm ci failed (is package-lock.json committed and current?)"
fi

# ---------------------------------------------------------------------------
step "Unit tests (node --test)"
tests=$(files '*.test.js' '*.test.mjs')
if [ -n "$tests" ]; then
  # shellcheck disable=SC2086
  node --test $tests || bad "unit tests failed"
else
  echo "skip: no *.test.js or *.test.mjs files yet"
fi

page=index.html # what the attribution step reads: the built page, once there is a build
has_script() { python3 -c 'import json,sys; sys.exit(0 if sys.argv[1] in json.load(open("package.json")).get("scripts",{}) else 1)' "$1"; }
if [ -f package.json ]; then
  if has_script test; then
    step "npm test"
    npm test --silent || bad "npm test failed"
  fi
  if has_script build; then
    step "Site builds"
    page=dist/index.html
    rm -rf dist
    npm run build --silent || bad "npm run build failed"
    [ -f "$page" ] || bad "npm run build did not write $page"
  fi
fi

# ---------------------------------------------------------------------------
step "Third-party URLs are pinned (plan.md §2)"
while IFS= read -r f; do
  [ -n "$f" ] || continue
  # unpkg / jsdelivr URLs must name an exact version: pkg@1.2.3
  while IFS= read -r url; do
    [ -n "$url" ] || continue
    if ! printf '%s' "$url" | grep -Eq '@[0-9]+\.[0-9]+\.[0-9]+'; then
      bad "$f: CDN URL is not pinned to an exact version: $url"
    fi
  done < <(grep -Eo 'https://(unpkg\.com|cdn\.jsdelivr\.net)/[^"'"'"' )>]+' "$f" || true)
done < <(files '*.html' '*.js' '*.mjs' '*.css')

# ---------------------------------------------------------------------------
step "Required attribution and disclaimer (plan.md §6.6)"
if [ -f "$page" ]; then
  grep -q 'OpenStreetMap' "$page" || bad "$page: OpenStreetMap attribution is missing"
  grep -q 'OpenFreeMap' "$page" || bad "$page: OpenFreeMap attribution is missing"
  grep -qi 'not an official city of winnipeg site' "$page" || bad "$page: the 'Not an official City of Winnipeg site' disclaimer is missing"
else
  echo "skip: no $page yet"
fi

# ---------------------------------------------------------------------------
step "No secrets committed"
while IFS= read -r f; do
  [ -n "$f" ] || continue
  if grep -EIq -- '-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{30,}|xox[abp]-[A-Za-z0-9-]{10,}|sb_secret_[A-Za-z0-9_-]{10,}' "$f"; then
    bad "$f looks like it contains a secret"
  fi
done < <(files)

# ---------------------------------------------------------------------------
echo
if [ "$fail" -ne 0 ]; then
  echo "checks: FAILED"
  exit 1
fi
echo "checks: passed"
