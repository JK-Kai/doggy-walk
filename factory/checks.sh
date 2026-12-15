#!/usr/bin/env bash
# The factory's gate for Leashline. It runs in a job's worktree; exit 0 only when the branch is
# fit to review. Every check skips cleanly until the files it checks exist, so the gate grows
# with the build phases in plan.md §10. Needs: bash, git, python3, node (18+).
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
step "data/parks.json matches the schema (plan.md §5.1)"
if [ -f data/parks.json ]; then
  python3 - data/parks.json <<'PY' || fail=1
import json, re, sys
d = json.load(open(sys.argv[1]))
errs = []
if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d.get("updated", ""))):
    errs.append("'updated' must be a YYYY-MM-DD date")
if not d.get("source"):
    errs.append("'source' is missing")
places = d.get("places")
if not isinstance(places, list) or not places:
    errs.append("'places' must be a non-empty list")
    places = []
seen = set()
counts = {"off": 0, "rink": 0, "on": 0}
for i, p in enumerate(places):
    pid = p.get("id", "")
    where = "place %d (%s)" % (i, pid or "no id")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", pid):
        errs.append("%s: id must be a lowercase slug" % where)
    if pid in seen:
        errs.append("%s: duplicate id" % where)
    seen.add(pid)
    if not p.get("name"):
        errs.append("%s: name is missing" % where)
    t = p.get("type")
    if t not in counts:
        errs.append("%s: type must be off, rink or on" % where)
    else:
        counts[t] += 1
    lat, lon = p.get("lat"), p.get("lon")
    if not (isinstance(lat, (int, float)) and isinstance(lon, (int, float))
            and 49.60 <= lat <= 50.10 and -97.50 <= lon <= -96.80):
        errs.append("%s: lat/lon missing or outside the Winnipeg area" % where)
    if "fenced" in p and p["fenced"] not in (True, False, "puppy"):
        errs.append("%s: fenced must be true, false or \"puppy\"" % where)
    for k in ("lit", "small_dog_area", "verified", "approx"):
        if k in p and not isinstance(p[k], bool):
            errs.append("%s: %s must be true or false" % (where, k))
    if "hectares" in p and not (isinstance(p["hectares"], (int, float)) and p["hectares"] > 0):
        errs.append("%s: hectares must be a positive number" % where)
for e in errs:
    print("FAIL: data/parks.json: " + e)
print("places: %(off)d off-leash, %(rink)d rinks, %(on)d on-leash" % counts)
sys.exit(1 if errs else 0)
PY
else
  echo "skip: no data/parks.json yet"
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
step "Unit tests (node --test)"
tests=$(files '*.test.js' '*.test.mjs')
if [ -n "$tests" ]; then
  # shellcheck disable=SC2086
  node --test $tests || bad "unit tests failed"
else
  echo "skip: no *.test.js or *.test.mjs files yet"
fi

if [ -f package.json ] && python3 -c 'import json,sys; sys.exit(0 if "test" in json.load(open("package.json")).get("scripts",{}) else 1)'; then
  step "npm test"
  npm test --silent || bad "npm test failed"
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
if [ -f index.html ]; then
  grep -q 'OpenStreetMap' index.html || bad "index.html: OpenStreetMap attribution is missing"
  grep -q 'OpenFreeMap' index.html || bad "index.html: OpenFreeMap attribution is missing"
  grep -qi 'not an official city of winnipeg site' index.html || bad "index.html: the 'Not an official City of Winnipeg site' disclaimer is missing"
else
  echo "skip: no index.html yet"
fi

# ---------------------------------------------------------------------------
step "No secrets committed"
while IFS= read -r f; do
  [ -n "$f" ] || continue
  if grep -EIq -- '-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{30,}|xox[abp]-[A-Za-z0-9-]{10,}' "$f"; then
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
