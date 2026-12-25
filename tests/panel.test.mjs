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
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { places } = JSON.parse(read('data/winnipeg.json'));
const [winnipeg] = JSON.parse(read('data/cities.json'));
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
    list.renderList(visible, filters, new Set(), winnipeg);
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
    list.showDetail(place(id), false, winnipeg);
    return byId['place-detail'].text;
  };
  assert.equal(shown('little-mountain').split('RM of Rosser').length, 2);
  assert.match(shown('kilcona'), /1229 Springfield Rd · North Kildonan/);
});

test('the leash rule tile shows the hours, season or leash rule', () => {
  const { list } = setup();
  byId['place-detail'].querySelector = () => new Node('h2');
  const rule = (shown) => {
    list.showDetail(shown, false, winnipeg);
    return byId['place-detail'].all().find((n) => n.tag === 'dd').text;
  };
  assert.equal(rule(place('kings')), 'Off-leash 7 am–11 pm');
  assert.equal(rule(place('norwood')), 'Off-leash April–November');
  assert.equal(rule(place('kildonan-park')), 'Leash required');
  assert.equal(rule({ ...place('kings'), hours: [] }), 'Off-leash, check posted hours');
});

// Runs app.js afresh at an address, with the real data files.
async function loadPage(search) {
  setup();
  const nodes = {};
  const { fetch, setInterval } = globalThis;
  const { querySelector, querySelectorAll } = document;
  const copyNodes = [...read('index.html').matchAll(/data-copy="(\w+)"/g)].map(([, key]) => {
    const node = new Node();
    node.dataset.copy = key;
    return node;
  });
  const ruleNodes = Array.from({ length: 6 }, () => new Node('p'));
  const fetched = [];
  document.querySelector = (selector) => (nodes[selector] ??= new Node());
  document.querySelectorAll = (selector) => (
    { '[data-copy]': copyNodes, '.rule-card p': ruleNodes }[selector] ?? []);
  globalThis.location = { search };
  globalThis.setInterval = () => {};
  globalThis.fetch = async (path) => {
    fetched.push(path);
    return { ok: true, json: async () => JSON.parse(read(path)) };
  };
  try {
    await import(`../js/app.js?page=${encodeURIComponent(search)}`);
  } finally {
    Object.assign(document, { querySelector, querySelectorAll });
    Object.assign(globalThis, { fetch, setInterval });
    delete globalThis.location;
  }
  return { nodes, copyNodes, ruleNodes, fetched };
}

test('every address without a known city loads Winnipeg, and never a path from the address', async () => {
  for (const search of ['', '?city=', '?city=nowhere', '?city=__proto__', '?city=../x', '?city=winnipeg']) {
    const { fetched } = await loadPage(search);
    assert.deepEqual(fetched, ['data/cities.json', 'data/winnipeg.json'], search);
    assert.equal(byId['place-list'].children.length, 45, search);
  }
});

test('the page gets its copy from the city, and its counts and rinks from the places', async () => {
  const { nodes, copyNodes, ruleNodes } = await loadPage('?copy');
  assert.equal(document.title, winnipeg.copy.title);
  assert.equal(nodes['meta[name="description"]'].attrs.content, winnipeg.copy.description);
  for (const node of copyNodes) assert.equal(node.text, winnipeg.copy[node.dataset.copy]);
  assert.deepEqual(ruleNodes.map((n) => n.text), winnipeg.rules);
  assert.equal(nodes['#official-page'].attrs.href, winnipeg.official_page.href);
  assert.equal(nodes['#attribution'].text, '© OpenStreetMap contributors · OpenFreeMap');
  assert.deepEqual(nodes['.sources'].children.map((n) => n.text), winnipeg.sources.map((s) => s.text));
  assert.deepEqual(nodes['.stats'].children.map((n) => n.text),
    ['16 off-leash areas', '9 seasonal rinks', '20 on-leash parks']);
  const rinks = nodes['.rink-table tbody'].children.map((row) => row.children.map((cell) => cell.text));
  assert.equal(rinks.length, 9);
  assert.deepEqual(rinks[0], ['Bronx Park CC', '720 Henderson Hwy']);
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
  list.showDetail(place('kings'), false, winnipeg);
  phone = false;
  const heading = document.activeElement;
  assert.equal(heading.tag, 'h2');
  assert.equal(heading.focusOptions.preventScroll, true);
  assert.deepEqual(heading.scrolled, { block: 'end' });
});
