import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStatus } from '../js/geo.js';
import { DEFAULT_FILTERS, countLabel, createList, directionsUrl, filterPlaces, normalizeFilters } from '../js/list.js';
import { load, save } from '../js/store.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const { places } = JSON.parse(read('../data/parks.json'));
const byId = (id) => places.find((p) => p.id === id);

const july = new Date('2026-07-01T18:00:00Z'); // 1 pm in Winnipeg
const show = (patch, now = july, saved = new Set()) =>
  filterPlaces(places, { ...DEFAULT_FILTERS, ...patch }, saved, now);
const ids = (list) => list.map((p) => p.id);

test('parks.json has every place in plan.md 5.2, at its coordinates', () => {
  const seed = read('../plan.md').split('### 5.2')[1].split('### 5.3')[0];
  const rows = [...seed.matchAll(/^\| ([a-z-]+) \| ([^|]+) \| ([^|]+) \| (49\.\d+), (-9\d\.\d+) \|/gm)];
  assert.equal(rows.length, 43);
  assert.equal(places.length, 43);
  for (const [, id, name, address, lat, lon] of rows) {
    const { name: n, address: a, lat: la, lon: lo } = byId(id);
    assert.deepEqual([n, a, la, lo], [name, address, Number(lat), Number(lon)]);
  }
});

test('parks.json has the sizes, fencing, lighting and notes from plan.md 5.2', () => {
  const plan = read('../plan.md');
  const seed = plan.split('### 5.2')[1].split('### 5.3')[0];
  const rows = [...seed.matchAll(/^\| [a-z-]+ \|.*\|$/gm)]
    .map(([row]) => row.slice(1, -1).split('|').map((cell) => cell.trim()))
    .filter(([id]) => id !== 'id');
  assert.equal(rows.length, 43);
  // The tables carry reminders to the owner and markdown, which don't belong on the page.
  const clean = (text) => text.replace(/\*\*[^*]*verify[^*]*\*\*/gi, '')
    .replace(/ \(`small_dog_area: true`\)/, '').replaceAll('**', '').trim() || undefined;
  const rinkNote = seed.match(/^Rink note .*\*"(.+)"\*$/m)[1];
  const fencing = { yes: true, no: false, puppy: 'puppy' };
  for (const row of rows) {
    const p = byId(row[0]);
    const facts = [p.type, p.hectares, p.fenced, p.notes];
    if (row.length === 7) {
      assert.deepEqual(facts, ['off', Number(row[4]) || undefined, fencing[row[5]], clean(row[6])], p.id);
    } else if (row.length === 4) assert.deepEqual(facts, ['rink', undefined, true, rinkNote], p.id);
    else assert.deepEqual(facts, ['on', undefined, undefined, clean(row[4])], p.id);
  }
  assert.deepEqual(ids(places.filter((p) => p.lit)), ['bonnycastle']);
  assert.deepEqual(ids(places.filter((p) => p.small_dog_area)), ['transcona']);
});

test('off-leash areas are open 7 am to 11 pm Winnipeg time, summer and winter', () => {
  const at = (iso) => openStatus({ type: 'off' }, new Date(iso));
  assert.deepEqual(at('2026-07-01T11:59:00Z'), { open: false, label: 'Opens 7 am' });
  assert.deepEqual(at('2026-07-01T12:00:00Z'), { open: true, label: 'Open till 11 pm' });
  assert.equal(at('2026-07-02T03:59:00Z').open, true);
  assert.equal(at('2026-07-02T04:00:00Z').open, false);
  assert.equal(at('2026-01-15T12:59:00Z').open, false);
  assert.equal(at('2026-01-15T13:00:00Z').open, true);
  assert.equal(at('2026-01-15T06:00:00Z').open, false); // midnight
});

test('rinks are in season April to November by the Winnipeg calendar', () => {
  const at = (iso) => openStatus({ type: 'rink' }, new Date(iso));
  assert.deepEqual(at('2026-04-01T04:59:00Z'), { open: false, label: 'Closed until April' });
  assert.deepEqual(at('2026-04-01T05:00:00Z'), { open: true, label: 'In season' });
  assert.equal(at('2025-12-01T05:59:00Z').open, true);
  assert.equal(at('2025-12-01T06:00:00Z').open, false);
});

test('on-leash parks have no open status', () => {
  assert.equal(openStatus({ type: 'on' }, july), null);
});

test('type tabs: off-leash includes rinks, and the rinks chip removes them', () => {
  assert.equal(show({}).length, 43);
  assert.equal(show({ tab: 'off' }).length, 24);
  assert.equal(show({ tab: 'off', rinks: false }).length, 15);
  assert.equal(show({ tab: 'on' }).length, 19);
});

test('chips narrow the list and combine', () => {
  assert.deepEqual(ids(show({ fenced: true, rinks: false })), ['bonnycastle', 'whyte-ridge']);
  assert.ok(show({ big: true }).every((p) => p.hectares >= 4));
  assert.ok(ids(show({ big: true })).includes('westview')); // exactly 4 ha
  assert.deepEqual(ids(show({ smallDog: true })), ['transcona']);
  assert.deepEqual(ids(show({ saved: true }, july, new Set(['kings']))), ['kings']);
});

test('open now follows the clock and season', () => {
  assert.equal(show({ openNow: true }).length, 24);
  assert.equal(show({ openNow: true }, new Date('2026-12-24T18:00:00Z')).length, 15);
  assert.equal(show({ openNow: true }, new Date('2026-12-24T08:00:00Z')).length, 0);
});

test('search covers name, address and area, ignoring case, accents and apostrophes', () => {
  assert.deepEqual(ids(show({ search: 'KILCÓNA' })), ['kilcona', 'kilcona-trails']);
  assert.deepEqual(ids(show({ search: 'hekla' })), ['woodsworth']);
  assert.deepEqual(ids(show({ search: 'north kildonan' })), ['kilcona']);
  for (const search of ['kings park', 'king’s park', " King's "]) {
    assert.ok(ids(show({ search })).includes('kings'), search);
  }
  assert.equal(show({ search: 'zzz' }).length, 0);
});

test('sorted by type, then name', () => {
  const list = show({});
  assert.deepEqual([...new Set(list.map((p) => p.type))], ['off', 'rink', 'on']);
  const off = list.filter((p) => p.type === 'off').map((p) => p.name);
  assert.deepEqual(off, [...off].sort((a, b) => a.localeCompare(b, 'en')));
});

test('count label', () => {
  assert.equal(countLabel(places), '43 places · 24 off-leash');
  assert.equal(countLabel([byId('kings')]), '1 place · 1 off-leash');
  assert.equal(countLabel([]), '0 places');
});

test('directions go to the place, on foot', () => {
  assert.equal(directionsUrl(byId('westview')),
    'https://www.google.com/maps/dir/?api=1&destination=49.9058,-97.1815&travelmode=walking');
});

test('damaged saved filters fall back to the defaults', () => {
  assert.deepEqual(normalizeFilters(null), DEFAULT_FILTERS);
  assert.deepEqual(normalizeFilters({ tab: 'cats', search: 5, fenced: true, junk: 1 }),
    { ...DEFAULT_FILTERS, fenced: true });
});

test('leaving the detail view focuses the card, or the search box if the card is gone', () => {
  const focused = [];
  const cards = { kings: { focus: () => focused.push('kings') } };
  const elements = {};
  const element = (id) => (elements[id] ??= {
    addEventListener() {},
    focus: () => focused.push(id),
    querySelector: (selector) => cards[selector.match(/"(.+)"/)[1]] ?? null,
  });
  globalThis.document = { getElementById: element, querySelectorAll: () => [] };
  globalThis.CSS = { escape: String };
  try {
    const list = createList({});
    list.hideDetail('kings');
    delete cards.kings;
    list.hideDetail('kings');
    assert.deepEqual(focused, ['kings', 'search']);
  } finally {
    delete globalThis.document;
    delete globalThis.CSS;
  }
});

test('store survives missing storage and bad JSON', () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const use = (value) => Object.defineProperty(globalThis, 'localStorage', { value, configurable: true });
  try {
    use(undefined);
    save('k', 1);
    assert.equal(load('k', 'fallback'), 'fallback');
    use({ getItem: () => '{oops' });
    assert.equal(load('k', 'fallback'), 'fallback');
  } finally {
    if (real) Object.defineProperty(globalThis, 'localStorage', real);
    else delete globalThis.localStorage;
  }
});
