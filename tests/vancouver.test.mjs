import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leashRule, openStatus } from '../js/geo.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));
const { places } = read('vancouver.json');
const city = read('cities.json').find((c) => c.id === 'vancouver');
const byId = (id) => places.find((p) => p.id === id);
// Vancouver is UTC-7 all year. Hours past midnight UTC roll over to the next day.
const at = (day, hour) => new Date(Date.parse(`${day}T00:00:00Z`) + (hour + 7) * 3_600_000);
const status = (id, day, hour) => openStatus(byId(id), city, at(day, hour));
const label = (id, day, hour) => status(id, day, hour).label;

test('47 off-leash areas in 42 parks, each with a position source, its own hours and fencing', () => {
  assert.equal(places.length, 47);
  assert.equal(new Set(places.map((p) => p.name.split(':')[0])).size, 42);
  for (const p of places) {
    assert.equal(p.type, 'off', p.id);
    assert.equal(p.position_source, 'city', p.id);
    assert.ok(p.hours && p.address && p.area && 'fenced' in p && 'small_dog_area' in p, p.id);
    assert.ok(!('verified' in p), p.id);
  }
});

test('a split-hours park is closed at midday in Vancouver, wherever the device is, summer and winter', () => {
  const before = process.env.TZ;
  try {
    for (const zone of ['Asia/Tokyo', 'America/Toronto', 'UTC']) {
      process.env.TZ = zone;
      for (const day of ['2026-07-01', '2027-01-15']) {
        assert.deepEqual(status('valdez-park', day, 12), { open: false, label: 'Opens 5 pm' }, `${zone} ${day}`);
        assert.equal(label('valdez-park', day, 9), 'Open till 10 am', `${zone} ${day}`);
        assert.equal(label('valdez-park', day, 17), 'Open till 10 pm', `${zone} ${day}`);
      }
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test('Hadden Park is split from May to September and open all day otherwise', () => {
  assert.equal(label('park-hadden-park', '2027-04-30', 12), 'Open till 10 pm');
  assert.equal(label('park-hadden-park', '2027-05-01', 12), 'Opens 5 pm');
  assert.equal(label('park-hadden-park', '2027-09-30', 12), 'Opens 5 pm');
  assert.equal(label('park-hadden-park', '2027-10-01', 12), 'Open till 10 pm');
});

test('Killarney Park is open all day from June 15 to September 1, the earliest Labour Day', () => {
  assert.equal(label('killarney-park', '2027-06-14', 12), 'Opens 5 pm');
  assert.equal(label('killarney-park', '2027-06-15', 12), 'Open till 10 pm');
  assert.equal(label('killarney-park', '2027-09-01', 12), 'Open till 10 pm');
  assert.equal(label('killarney-park', '2027-09-02', 12), 'Opens 5 pm');
});

test('the Charleson waterfall area is split from June to September', () => {
  assert.equal(label('charleson-park-waterfall', '2027-05-31', 12), 'Open till 10 pm');
  assert.equal(label('charleson-park-waterfall', '2027-06-01', 12), 'Opens 5 pm');
  assert.equal(label('charleson-park-waterfall', '2027-10-01', 12), 'Open till 10 pm');
});

test('the seasonal areas are closed to off-leash dogs from May to September', () => {
  for (const id of ['new-brighton-park-beach', 'fraser-river-park-east']) {
    assert.equal(status(id, '2027-04-30', 12).open, true, id);
    for (const day of ['2027-05-01', '2027-07-01']) {
      assert.deepEqual(status(id, day, 12), { open: false, label: 'Closed' }, `${id} ${day}`);
    }
    assert.match(label(id, '2027-09-30', 12), /^Opens [56] am$/); // the next morning
    assert.equal(leashRule(byId(id), city, at('2027-07-01', 12)), 'Closed today');
    assert.equal(status(id, '2027-10-01', 12).open, true, id);
  }
});

test('Nat Bailey Stadium is closed, and its leash rule does not promise hours', () => {
  assert.deepEqual(status('nat-bailey-stadium', '2027-07-01', 12),
    { open: false, label: 'Closed: nearby construction' });
  assert.equal(leashRule(byId('nat-bailey-stadium'), city, at('2027-07-01', 12)), 'Closed for now');
});
