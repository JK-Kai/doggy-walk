import { openStatus } from './geo.js';
import { createList, filterPlaces, normalizeFilters } from './list.js';
import { load, save } from './store.js';

// Mobile menu toggle.
const toggle = document.getElementById('menu-toggle');
const header = document.querySelector('.site-header');

function setOpen(open) {
  if (!toggle) return;
  toggle.setAttribute('aria-expanded', String(open));
  if (header) header.classList.toggle('menu-open', open);
}

if (toggle) {
  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });
  document.querySelectorAll('#site-nav a').forEach((a) => {
    a.addEventListener('click', () => setOpen(false));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
}

// Places: this file owns the state; list.js draws it.
const PREFS_KEY = 'leashline.prefs.v1';
const FAVS_KEY = 'leashline.favs.v1';
const savedFavs = load(FAVS_KEY, []);

const state = {
  places: [],
  filters: normalizeFilters(load(PREFS_KEY, null)),
  saved: new Set(Array.isArray(savedFavs) ? savedFavs : []),
  selectedId: null,
};

const list = createList({ onFilters: setFilters, onSelect: selectPlace, onToggleSave: toggleSave });
const findPlace = (id) => state.places.find((p) => p.id === id);

// Redraws everything that depends on the filters.
function refresh() {
  // Before the data arrives, or if it never does, keep what's on screen.
  if (!state.places.length) return;
  list.renderList(filterPlaces(state.places, state.filters, state.saved), state.filters, state.saved);
}

function setFilters(patch) {
  state.filters = { ...state.filters, ...patch };
  save(PREFS_KEY, state.filters);
  refresh();
}

// Pass null to go back to the list.
function selectPlace(id) {
  const previousId = state.selectedId;
  const place = findPlace(id);
  state.selectedId = place ? id : null;
  if (place) list.showDetail(place, state.saved.has(id));
  else if (previousId) list.hideDetail(previousId);
}

function toggleSave(id) {
  if (!state.saved.delete(id)) state.saved.add(id);
  save(FAVS_KEY, [...state.saved]);
  refresh();
  return state.saved.has(id);
}

// Redraw on the minute only when a status flips, so screen readers aren't interrupted.
const statusKey = () => state.places.map((p) => openStatus(p)?.label).join();

try {
  const response = await fetch('data/parks.json');
  if (!response.ok) throw new Error(`parks.json: HTTP ${response.status}`);
  state.places = (await response.json()).places;
  refresh();
  let lastStatus = statusKey();
  setInterval(() => {
    if (statusKey() === lastStatus) return;
    lastStatus = statusKey();
    refresh();
    if (state.selectedId) list.updateDetailStatus(findPlace(state.selectedId));
  }, 60_000);
} catch (error) {
  console.error(error);
  list.showError();
}
