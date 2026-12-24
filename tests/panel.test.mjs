import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Just enough DOM to run app.js and list.js.
class Node {
  constructor(tag = 'div') {
    Object.assign(this, { tag, children: [], attrs: {}, dataset: {}, listeners: {},
      className: '', textContent: '', value: '', hidden: false });
  }
  setAttribute(k, v) {
    this.attrs[k] = v;
    if (k.startsWith('data-')) this.dataset[k.slice(5)] = v;
  }
  getAttribute(k) { return this.attrs[k]; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  fire(type, event = {}) { this.listeners[type](event); }
  all() { return this.children.filter((c) => c instanceof Node).flatMap((c) => [c, ...c.all()]); }
  get text() { return this.textContent + this.children.map((c) => c.text ?? c).join(''); }
  contains(node) { return this.all().includes(node); }
  querySelector(selector) {
    const key = selector.match(/data-key="(.*)"/)?.[1];
    return this.all().find((n) => (key ? n.dataset.key === key : n.tag === selector)) ?? null;
  }
  focus(options) { document.activeElement = this; this.focusOptions = options; }
  scrollIntoView(options) { this.scrolled = options; }
}

const byId = {};
globalThis.document = {
  getElementById: (id) => (byId[id] ??= new Node()),
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag) => new Node(tag),
  addEventListener: () => {},
};
globalThis.CSS = { escape: (s) => s };
let phone = false;
globalThis.matchMedia = () => ({ matches: phone });

const { createList } = await import('../js/list.js');
const { places } = JSON.parse(readFileSync(new URL('../data/parks.json', import.meta.url), 'utf8'));
const place = (id) => places.find((p) => p.id === id);
const filters = { tab: 'all', search: '' };
const setup = () => {
  for (const id of Object.keys(byId)) delete byId[id];
  const selected = [];
  const list = createList({ onSelect: (id) => selected.push(id), onFilters: () => {} });
  return { list, selected };
};

test('back focuses the card, or what is left when a filter removed it', () => {
  const { list } = setup();
  const back = (visible, id) => {
    list.renderList(visible, filters, new Set());
    list.hideDetail(id);
    return document.activeElement;
  };
  const two = [place('kings'), place('westview')];
  assert.equal(back(two, 'westview').dataset.key, 'westview');
  assert.equal(back(two, 'kilcona').dataset.key, 'kings');
  assert.equal(back([], 'kilcona').text, 'Clear filters');
});

test('escape closes the detail from anywhere in #explore, and only when it is open', () => {
  const { selected } = setup();
  byId['place-detail'].hidden = true;
  byId.explore.fire('keydown', { key: 'Escape' });
  assert.deepEqual(selected, []);
  byId['place-detail'].hidden = false;
  byId.explore.fire('keydown', { key: 'Escape' });
  assert.deepEqual(selected, [null]);
});

test('detail does not repeat an area already in the address', () => {
  const { list } = setup();
  byId['place-detail'].querySelector = () => new Node('h2');
  const shown = (id) => {
    list.showDetail(place(id), false);
    return byId['place-detail'].text;
  };
  assert.equal(shown('little-mountain').split('RM of Rosser').length, 2);
  assert.match(shown('kilcona'), /1229 Springfield Rd · North Kildonan/);
});

test('a failed load stays on screen when filters are used', async () => {
  setup();
  const { fetch, localStorage } = globalThis;
  const logged = console.error;
  globalThis.fetch = async () => ({ ok: false, status: 500 });
  Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
  console.error = () => {};
  try {
    await import('../js/app.js');
    byId.search.value = 'kil';
    byId.search.fire('input');
    assert.match(byId['place-list'].text, /didn't load/);
    assert.equal(byId['place-count'].textContent, '');
  } finally {
    globalThis.fetch = fetch;
    console.error = logged;
    Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true });
  }
});

test('on a phone, opening a place scrolls only far enough to show its name', () => {
  const { list } = setup();
  phone = true;
  list.showDetail(place('kings'), false);
  phone = false;
  const heading = document.activeElement;
  assert.equal(heading.tag, 'h2');
  assert.equal(heading.focusOptions.preventScroll, true);
  assert.deepEqual(heading.scrolled, { block: 'end' });
});
