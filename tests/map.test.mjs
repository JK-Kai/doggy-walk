import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_FILTERS, toggleType, typesShown } from '../js/list.js';
import { FALLBACK_STYLE, boundsOf, createLegend, layerColour, pinTilt, recolour } from '../js/map.js';

const { places } = JSON.parse(readFileSync(new URL('../data/winnipeg.json', import.meta.url), 'utf8'));

test('recolouring tints land, water, parks and major roads, and leaves labels and casings alone', () => {
  const colour = (id, type) => layerColour({ id, type })?.[1] ?? null;
  assert.equal(colour('background', 'background'), '#FFF6DF');
  assert.equal(colour('water', 'fill'), '#BDE8FF');
  assert.equal(colour('waterway_river', 'line'), '#8FD6FF');
  assert.equal(colour('park', 'fill'), '#CFF2C9');
  assert.equal(colour('landcover_wood', 'fill'), '#B5E8AE');
  assert.equal(colour('building', 'fill'), '#F6E7C8');
  assert.equal(colour('road_trunk_primary', 'line'), '#FFE08A');
  assert.equal(colour('road_trunk_primary_casing', 'line'), null);
  assert.equal(colour('water_name', 'symbol'), null);
  assert.equal(colour('highway-name-major', 'symbol'), null);
});

test('recolouring matches the layer names the live liberty style uses', () => {
  const colour = (id, type) => layerColour({ id, type })?.[1] ?? null;
  assert.equal(colour('landcover_grass', 'fill'), '#CFF2C9');
  assert.equal(colour('building-3d', 'fill-extrusion'), '#F6E7C8');
  for (const id of ['waterway_tunnel', 'waterway_other']) assert.equal(colour(id, 'line'), '#8FD6FF', id);
  for (const part of ['road', 'bridge', 'tunnel']) {
    for (const road of ['motorway', 'motorway_link', 'trunk_primary', 'secondary_tertiary']) {
      assert.equal(colour(`${part}_${road}`, 'line'), '#FFE08A', `${part}_${road}`);
      assert.equal(colour(`${part}_${road}_casing`, 'line'), null, `${part}_${road}_casing`);
    }
  }
  for (const id of ['waterway_line_label', 'water_name_point_label', 'highway-name-minor', 'highway-name-path']) {
    assert.equal(colour(id, 'symbol'), null, id);
  }
});

test('recolouring survives a style with no layers and a layer that refuses the change', () => {
  assert.doesNotThrow(() => recolour({ getStyle: () => undefined }));
  const painted = [];
  recolour({
    getStyle: () => ({ layers: [{ id: 'water', type: 'fill' }, { id: 'park', type: 'fill' }] }),
    setPaintProperty: (id) => {
      if (id === 'water') throw new Error('no such layer');
      painted.push(id);
    },
  });
  assert.deepEqual(painted, ['park']);
});

test('a pin keeps the same tilt, within 6 degrees', () => {
  for (const { id } of places) {
    assert.equal(pinTilt(id), pinTilt(id));
    assert.ok(Math.abs(pinTilt(id)) <= 6, id);
  }
  assert.ok(new Set(places.map((p) => pinTilt(p.id))).size > 5);
});

test('fit city covers every place', () => {
  const [[west, south], [east, north]] = boundsOf(places);
  for (const p of places) {
    assert.ok(p.lon >= west && p.lon <= east && p.lat >= south && p.lat <= north, p.id);
  }
});

test('the fallback map credits OpenStreetMap', () => {
  assert.match(FALLBACK_STYLE.sources.osm.attribution, /OpenStreetMap contributors/);
});

test('the legend shows and hides types through the list filters', () => {
  const press = (filters, type) => ({ ...filters, ...toggleType(filters, type) });
  const all = DEFAULT_FILTERS;
  assert.deepEqual(typesShown(all), { off: true, rink: true, on: true });
  assert.deepEqual(typesShown(press(all, 'rink')), { off: true, rink: false, on: true });
  assert.deepEqual(typesShown(press(all, 'on')), { off: true, rink: true, on: false });
  assert.deepEqual(typesShown(press(all, 'off')), { off: false, rink: false, on: true });
  assert.deepEqual(typesShown(press(press(all, 'off'), 'rink')), { off: true, rink: true, on: true });
});

test('the legend lists only the types a city has', () => {
  const node = () => ({ dataset: {}, style: {}, setAttribute() {}, append() {}, addEventListener() {} });
  globalThis.document = { createElement: node, createElementNS: node };
  try {
    assert.deepEqual(Object.keys(createLegend(places, () => {}).buttons), ['off', 'rink', 'on']);
    assert.deepEqual(Object.keys(createLegend([{ type: 'off' }, { type: 'on' }], () => {}).buttons), ['off', 'on']);
    // One type is a plain key: there is nothing to switch between.
    assert.deepEqual(createLegend([{ type: 'off' }], () => {}).buttons, {});
  } finally {
    delete globalThis.document;
  }
});
