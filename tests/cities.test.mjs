import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leashRule, openStatus } from '../js/geo.js';
import { DEFAULT_FILTERS, filterPlaces } from '../js/list.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const cities = JSON.parse(read('data/cities.json'));
const placesOf = (city) => JSON.parse(read(`data/${city.id}.json`)).places;
const winnipeg = cities.find((c) => c.id === 'winnipeg');

// --- Data -------------------------------------------------------------------

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isDay = (value) => /^\d\d-\d\d$/.test(value)
  && new Date(`2000-${value}T00:00:00Z`).toJSON()?.slice(5, 10) === value;
const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

// Periods must be in order and not overlap, which openStatus relies on.
const isPeriods = (open) => Array.isArray(open) && open.every((period, i) => (
  Array.isArray(period) && period.length === 2 && isTime(period[0])
  && (isTime(period[1]) || period[1] === '24:00') && period[0] < period[1]
  && (i === 0 || open[i - 1][1] <= period[0])));
const isHours = (hours) => Array.isArray(hours) && hours.length > 0 && hours.every((range) => (
  isPeriods(range?.open)
  && (('from' in range || 'to' in range) ? isDay(range.from) && isDay(range.to) : true)));

/** What is wrong with one place, as a list of field names. */
function problems(place, [[west, south], [east, north]]) {
  const optional = {
    position_source: (v) => ['city', 'osm'].includes(v),
    hours: isHours,
    restrictions: (v) => typeof v === 'string',
    closed: isText,
    fenced: (v) => [true, false, 'puppy', 'partial'].includes(v),
  };
  const bad = Object.keys(optional).filter((key) => key in place && !optional[key](place[key]));
  if (!(place.lat >= south && place.lat <= north && place.lon >= west && place.lon <= east)) bad.push('position');
  if (!['off', 'rink', 'on'].includes(place.type)) bad.push('type');
  return bad;
}

test('every city has its settings, and OpenStreetMap and OpenFreeMap credits', () => {
  for (const city of cities) {
    assert.match(city.id, /^[a-z]+(-[a-z]+)*$/);
    assert.ok(isText(city.name), city.id);
    assert.doesNotThrow(() => new Intl.DateTimeFormat('en-CA', { timeZone: city.timezone }));
    const [[west, south], [east, north]] = city.bounds;
    const [lon, lat] = city.center;
    assert.ok(west < lon && lon < east && south < lat && lat < north, `${city.id} centre`);
    if ('default_hours' in city) assert.ok(isHours(city.default_hours), `${city.id} default_hours`);
    if ('rink_season' in city) assert.ok(isDay(city.rink_season.from) && isDay(city.rink_season.to));
    const keys = [...read('index.html').matchAll(/data-copy="(\w+)"/g)].map(([, key]) => key);
    for (const key of ['title', 'description', ...keys]) assert.ok(isText(city.copy[key]), `${city.id} ${key}`);
    assert.equal(city.rules.length, 6);
    assert.ok(isText(city.reminder), `${city.id} reminder`);
    assert.ok(city.copy.disclaimer.includes(`Not an official City of ${city.name} site`));
    const credits = city.attribution.map((c) => c.text).join();
    assert.match(credits, /OpenStreetMap/);
    assert.match(credits, /OpenFreeMap/);
    for (const { href } of [city.official_page, ...city.sources, ...city.attribution]) {
      if (href) assert.match(href, /^https:\/\//);
    }
  }
});

test('every place is inside its city, with valid optional fields and an id no other city uses', () => {
  const ids = [];
  for (const city of cities) {
    for (const place of placesOf(city)) {
      assert.deepEqual(problems(place, city.bounds), [], `${city.id}: ${place.id}`);
      ids.push(place.id);
    }
  }
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(cities.map((c) => c.id)).size, cities.length);
});

test('the place check accepts the optional fields and catches bad ones', () => {
  const good = { type: 'off', lat: 49.9, lon: -97.1 };
  const check = (patch) => problems({ ...good, ...patch }, winnipeg.bounds);
  assert.deepEqual(check({ position_source: 'osm', restrictions: 'No dogs on the beach', closed: 'flooding',
    fenced: 'partial', hours: [{ from: '10-01', to: '04-30', open: [['06:00', '10:00'], ['17:00', '24:00']] }] }), []);
  assert.deepEqual(check({ lat: 43.7 }), ['position']);
  assert.deepEqual(check({ position_source: 'google', closed: '', fenced: 'yes', restrictions: 5 }),
    ['position_source', 'restrictions', 'closed', 'fenced']);
  for (const hours of [
    [], [{}], [{ open: [['7:00', '23:00']] }], [{ open: [['23:00', '07:00']] }],
    [{ open: [['06:00', '10:00'], ['09:00', '12:00']] }], [{ from: '05-01', open: [] }],
    [{ from: '02-30', to: '05-01', open: [] }],
  ]) assert.deepEqual(check({ hours }), ['hours'], JSON.stringify(hours));
});

test('the text in index.html matches the winnipeg entry', () => {
  const html = read('index.html').replace(/>\s+</g, '><');
  const { copy } = winnipeg;
  const link = ({ text, href }) => (href ? `<a href="${href}">${text}</a>` : text);
  assert.ok(html.includes(`<title>${copy.title}</title>`));
  assert.ok(html.includes(`<meta name="description" content="${copy.description}">`));
  const marked = [...html.matchAll(/data-copy="(\w+)">([^<]*)</g)].map(([, key, text]) => [key, text]);
  assert.deepEqual(Object.fromEntries([['title', copy.title], ['description', copy.description], ...marked]), copy);
  const rules = [...html.matchAll(/<li class="rule-card">.*?<p>([^<]*)<\/p>/g)].map(([, text]) => text);
  assert.deepEqual(rules, winnipeg.rules);
  const { text, href } = winnipeg.official_page;
  assert.ok(html.includes(`<a id="official-page" href="${href}">${text}</a>`));
  assert.ok(html.includes(`<ul class="sources">${winnipeg.sources.map((s) => `<li>${link(s)}</li>`).join('')}</ul>`));
  assert.ok(html.includes(`<p id="attribution">${winnipeg.attribution.map(link).join(' · ')}</p>`));
  const rows = placesOf(winnipeg).filter((p) => p.type === 'rink').map((p) => (
    `<tr><td data-label="Name">${p.name}</td><td data-label="Address">${p.address}</td></tr>`));
  assert.ok(html.includes(`<tbody>${rows.join('')}</tbody>`));
});

// --- Hours ------------------------------------------------------------------

const vancouver = { timezone: 'America/Vancouver' };
const seasonal = { type: 'off', hours: [
  { from: '05-01', to: '09-30', open: [['06:00', '10:00'], ['17:00', '22:00']] },
  { from: '10-01', to: '04-30', open: [['06:00', '22:30']] },
] };
const label = (place, city, iso) => openStatus(place, city, new Date(iso)).label;

test('split hours name the next change', () => {
  // July: Vancouver is UTC-7.
  assert.equal(label(seasonal, vancouver, '2026-07-01T12:59:00Z'), 'Opens 6 am');
  assert.equal(label(seasonal, vancouver, '2026-07-01T13:00:00Z'), 'Open till 10 am');
  assert.deepEqual(openStatus(seasonal, vancouver, new Date('2026-07-01T17:00:00Z')),
    { open: false, label: 'Opens 5 pm' });
  assert.equal(label(seasonal, vancouver, '2026-07-02T00:00:00Z'), 'Open till 10 pm');
  assert.equal(label(seasonal, vancouver, '2026-07-02T05:00:00Z'), 'Opens 6 am');
  assert.equal(leashRule(seasonal, vancouver, new Date('2026-07-01T19:00:00Z')),
    'Off-leash 6 am–10 am, 5 pm–10 pm');
});

test('seasonal hours switch on their dates, include both ends and wrap the new year', () => {
  const at = (iso) => label(seasonal, winnipeg, iso);
  assert.equal(at('2026-09-30T17:00:00Z'), 'Opens 5 pm');
  assert.equal(at('2026-10-01T17:00:00Z'), 'Open till 10:30 pm');
  assert.equal(at('2026-12-31T18:00:00Z'), 'Open till 10:30 pm');
  assert.equal(at('2027-01-01T18:00:00Z'), 'Open till 10:30 pm');
  assert.equal(at('2026-04-30T17:00:00Z'), 'Open till 10:30 pm');
  assert.equal(at('2026-05-01T17:00:00Z'), 'Opens 5 pm');
});

test("after closing, the next opening uses tomorrow's dates", () => {
  const place = { type: 'off', hours: [
    { from: '01-01', to: '12-31', open: [['08:00', '20:00']] },
  ] };
  assert.equal(label(place, winnipeg, '2027-01-01T04:00:00Z'), 'Opens 8 am'); // 10 pm, December 31
  place.hours = [
    { from: '05-01', to: '09-30', open: [['06:00', '22:00']] },
    { from: '10-01', to: '04-30', open: [['09:15', '17:00']] },
  ];
  assert.equal(label(place, winnipeg, '2026-10-01T04:00:00Z'), 'Opens 9:15 am'); // 11 pm, September 30
  place.hours[1].open = [];
  assert.equal(label(place, winnipeg, '2026-10-01T04:00:00Z'), 'Closed');
  assert.equal(leashRule(place, winnipeg, new Date('2026-10-02T18:00:00Z')), 'Closed today');
});

test('a period can run to midnight', () => {
  const place = { type: 'off', hours: [{ open: [['12:00', '24:00']] }] };
  assert.equal(label(place, winnipeg, '2026-07-02T04:59:00Z'), 'Open till 12 am');
  assert.equal(label(place, winnipeg, '2026-07-02T05:00:00Z'), 'Opens 12 pm');
});

const unknown = { open: false, label: 'Check posted hours' };
const july = new Date('2026-07-01T18:00:00Z');

test('unknown hours say so, and never borrow the city default', () => {
  const mayOnly = { type: 'off', hours: [{ from: '05-01', to: '05-31', open: [['06:00', '22:00']] }] };
  assert.deepEqual(openStatus({ type: 'off' }, vancouver, july), unknown);
  assert.deepEqual(openStatus({ type: 'rink' }, vancouver, july), unknown);
  assert.deepEqual(openStatus({ type: 'rink' }, { ...winnipeg, rink_season: undefined }, july), unknown);
  assert.deepEqual(openStatus(mayOnly, winnipeg, july), unknown);
  assert.equal(leashRule(mayOnly, winnipeg, july), 'Off-leash, check posted hours');
});

test('a closed place is never open and says why, and any type can have its own hours', () => {
  const hours = [{ open: [['06:00', '22:00']] }];
  for (const type of ['off', 'rink', 'on']) {
    assert.deepEqual(openStatus({ type, hours, closed: 'flooding' }, winnipeg, july),
      { open: false, label: 'Closed: flooding' });
    assert.deepEqual(openStatus({ type, hours }, winnipeg, july), { open: true, label: 'Open till 10 pm' });
  }
});

test('open now leaves out closed and unknown-hours places', () => {
  const place = (id, extra) => ({ id, name: id, type: 'off', address: '', ...extra });
  const places = [place('open'), place('closed', { closed: 'flooding' }), place('unknown', { hours: [] })];
  const visible = filterPlaces(places, { ...DEFAULT_FILTERS, openNow: true }, new Set(), winnipeg, july);
  assert.deepEqual(visible.map((p) => p.id), ['open']);
});

test("status follows the city's clock, whatever the device's time zone", () => {
  const before = process.env.TZ;
  const place = { type: 'off', hours: [{ open: [['07:00', '23:00']] }] };
  const now = new Date('2026-07-01T13:00:00Z'); // 8 am in Winnipeg, 6 am in Vancouver
  try {
    for (const zone of ['Asia/Tokyo', 'America/Vancouver', 'UTC']) {
      process.env.TZ = zone;
      assert.equal(openStatus(place, winnipeg, now).open, true, zone);
      assert.equal(openStatus(place, vancouver, now).open, false, zone);
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
