import { pickCity, showCity } from './city.js';
import { openStatus } from './geo.js';
import { createList, filterPlaces, normalizeFilters, toggleType, typesShown } from './list.js';
import { createMap } from './map.js';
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
  city: null, // its entry in data/cities.json
  places: [],
  filters: normalizeFilters(load(PREFS_KEY, null)),
  saved: new Set(Array.isArray(savedFavs) ? savedFavs : []),
  selectedId: null,
};

const list = createList({ onFilters: setFilters, onSelect: selectPlace, onToggleSave: toggleSave });
let map = null; // set once the map is ready; the list works without it
const findPlace = (id) => state.places.find((p) => p.id === id);

// Redraws everything that depends on the filters.
function refresh() {
  // Before the data arrives, or if it never does, keep what's on screen.
  if (!state.places.length) return;
  const visible = filterPlaces(state.places, state.filters, state.saved, state.city);
  list.renderList(visible, state.filters, state.saved, state.city);
  map?.setVisible(visible.map((p) => p.id));
  map?.setTypes(typesShown(state.filters));
}

function setFilters(patch) {
  state.filters = { ...state.filters, ...patch };
  save(PREFS_KEY, state.filters);
  refresh();
}

// Pass null to go back to the list.
function selectPlace(id, { fly = true } = {}) {
  const previousId = state.selectedId;
  const place = findPlace(id);
  state.selectedId = place ? id : null;
  if (place) list.showDetail(place, state.saved.has(id), state.city);
  else if (previousId) list.hideDetail(previousId);
  map?.select(state.selectedId, { fly });
}

function toggleSave(id) {
  if (!state.saved.delete(id)) state.saved.add(id);
  save(FAVS_KEY, [...state.saved]);
  refresh();
  return state.saved.has(id);
}

// Pointing at or tabbing to a card lifts its pin.
const placeList = document.getElementById('place-list');
const highlightCard = (e) => map?.highlight(e.target.closest('[data-key]')?.dataset.key ?? null);
for (const type of ['pointerover', 'focusin']) placeList.addEventListener(type, highlightCard);
for (const type of ['pointerleave', 'focusout']) placeList.addEventListener(type, () => map?.highlight(null));

function mapNote(text) {
  const note = document.createElement('p');
  note.className = 'map-note';
  note.setAttribute('role', 'status');
  document.getElementById('map').append(note);
  note.textContent = text;
  return note;
}

async function startMap() {
  try {
    map = await createMap({
      container: document.getElementById('map'),
      center: state.city.center,
      places: state.places,
      onSelect: (id) => selectPlace(id, { fly: false }),
      onTypeToggle: (type) => setFilters(toggleType(state.filters, type)),
      onFallback: () => {
        const note = mapNote("The usual map didn't load, so here's a plainer one.");
        setTimeout(() => note.remove(), 8000);
      },
    });
    refresh();
    if (state.selectedId) map.select(state.selectedId, { fly: true });
  } catch (error) {
    console.error(error);
    mapNote("The map didn't load. The list of places still works.");
  }
}

// Redraw on the minute only when a status flips, so screen readers aren't interrupted.
const statusKey = () => state.places.map((p) => openStatus(p, state.city)?.label).join();

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

try {
  state.city = pickCity(await getJson('data/cities.json'), location.search);
  state.places = (await getJson(`data/${state.city.id}.json`)).places;
  showCity(state.city, state.places);
  refresh();
  startMap();
  let lastStatus = statusKey();
  setInterval(() => {
    if (statusKey() === lastStatus) return;
    lastStatus = statusKey();
    refresh();
    if (state.selectedId) list.updateDetailStatus(findPlace(state.selectedId), state.city);
  }, 60_000);
} catch (error) {
  console.error(error);
  list.showError();
}
