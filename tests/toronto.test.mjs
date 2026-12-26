import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leashRule, openStatus } from '../js/geo.js';
import { DEFAULT_FILTERS, filterPlaces } from '../js/list.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));
const { places } = read('toronto.json');
const city = read('cities.json').find((c) => c.id === 'toronto');
const byId = (id) => places.find((p) => p.id === id);
// Toronto's offset from UTC on the days used here: 4 hours in daylight time, 5 in standard time.
const at = (day, hour, offset) => new Date(Date.parse(`${day}T00:00:00Z`) + (hour + offset) * 3_600_000);
const summer = (day, hour) => at(day, hour, 4);
const winter = (day, hour) => at(day, hour, 5);
const status = (id, now) => openStatus(byId(id), city, now);
const label = (id, now) => status(id, now).label;
const unknown = { open: false, label: 'Check posted hours' };

test('87 off-leash areas, each with a City position and address, and the counts in the copy match', () => {
  assert.equal(places.length, 87);
  for (const p of places) {
    assert.equal(p.type, 'off', p.id);
    assert.equal(p.position_source, 'city', p.id);
    assert.ok(p.address && 'fenced' in p, p.id);
    assert.ok(!('verified' in p), p.id);
  }
  assert.match(city.copy.description, /\b87 off-leash/);
  assert.match(city.copy.hero, /\b87 off-leash/);
});

test('a split-hours park is closed at midday in Toronto, wherever the device is, summer and winter', () => {
  const before = process.env.TZ;
  try {
    for (const zone of ['Asia/Tokyo', 'America/Vancouver', 'UTC']) {
      process.env.TZ = zone;
      for (const time of [(h) => summer('2027-07-01', h), (h) => winter('2027-01-15', h)]) {
        assert.equal(label('craigleigh-gardens', time(5.9)), 'Opens 6 am', zone);
        assert.equal(label('craigleigh-gardens', time(6)), 'Open till 10 am', zone);
        assert.deepEqual(status('craigleigh-gardens', time(12)), { open: false, label: 'Opens 6 pm' }, zone);
        assert.equal(label('craigleigh-gardens', time(18)), 'Open till 10 pm', zone);
        assert.equal(label('craigleigh-gardens', time(22)), 'Opens 6 am', zone);
      }
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test('Oakcrest Parkette has three short periods', () => {
  assert.equal(leashRule(byId('oakcrest-parkette'), city, summer('2027-07-01', 12)),
    'Off-leash 7 am–8 am, 6 pm–7 pm, 9:30 pm–10 pm');
});

test('hours switch with the season, on the dates the City gives', () => {
  assert.equal(label('don-russell-memorial-park', summer('2027-04-30', 12)), 'Open till 12 am');
  assert.equal(label('don-russell-memorial-park', summer('2027-05-01', 12)), 'Opens 8 pm');
  assert.equal(label('don-russell-memorial-park', summer('2027-10-31', 12)), 'Opens 8 pm');
  assert.equal(label('don-russell-memorial-park', summer('2027-11-01', 12)), 'Open till 12 am');
  assert.equal(label('hillcrest-park', summer('2027-03-31', 12)), 'Open till 11 pm');
  assert.equal(label('hillcrest-park', summer('2027-04-01', 12)), 'Opens 8 pm');
  assert.equal(label('vermont-square-park', summer('2027-05-31', 19)), 'Open till 11 pm');
  assert.equal(label('vermont-square-park', summer('2027-06-01', 19)), 'Opens 8 pm');
});

test('Cassels Avenue has listed hours from May to September only', () => {
  assert.deepEqual(status('cassels-avenue-playground', summer('2027-04-30', 12)), unknown);
  assert.equal(label('cassels-avenue-playground', summer('2027-05-01', 12)), 'Opens 8 pm');
  assert.equal(label('cassels-avenue-playground', summer('2027-09-30', 21)), 'Open till 12 am');
  assert.deepEqual(status('cassels-avenue-playground', summer('2027-10-01', 21)), unknown);
});

test('hours the schema cannot hold are unknown, with the City\'s wording as a restriction', () => {
  const wording = {
    'botany-hill-park': /^Monday to Friday 7 a\.m\. to 9 p\.m\.; Saturday and Sunday 9 a\.m\./,
    'wychwood-barns-park': /^Tuesday to Saturday 7:30 a\.m\. to noon and 3 p\.m\. to 9 p\.m\.; Sunday to Monday/,
    'beresford-park': /excluding months when the natural ice rink is in operation/,
  };
  for (const [id, pattern] of Object.entries(wording)) {
    assert.deepEqual(status(id, summer('2027-07-01', 12)), unknown, id);
    assert.match(byId(id).restrictions, pattern);
  }
});

test('limits on commercial dog walkers do not change the public hours', () => {
  for (const id of ['raymore-park', 'earlscourt-park', 'coronation-park-toronto']) {
    assert.match(byId(id).restrictions, /^Commercial dog walkers only allowed /, id);
    assert.equal(status(id, winter('2027-01-16', 8)).open, true, id); // a Saturday, before 9 am
  }
});

test('"Open now" at midday leaves out unknown-hours and closed areas', () => {
  const now = summer('2027-07-01', 12);
  const ids = filterPlaces(places, { ...DEFAULT_FILTERS, openNow: true }, new Set(), city, now).map((p) => p.id);
  assert.ok(ids.includes('cherry-beach-clarke-beach-park'));
  for (const id of ['high-park', 'zorra-park', 'craigleigh-gardens']) assert.ok(!ids.includes(id), id);
  assert.deepEqual(status('high-park', now), unknown);
});
