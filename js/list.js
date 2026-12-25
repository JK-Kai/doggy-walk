// Places panel: filters, search, cards and the detail view. Knows nothing about the map.
import { leashRule, openStatus } from './geo.js';

export const DEFAULT_FILTERS = {
  tab: 'all', rinks: true, fenced: false, big: false, smallDog: false, openNow: false,
  saved: false, search: '',
};

/** Which of the type and size filters a city's places can use. The page hides the others. */
export function controlsFor(places) {
  const has = (type) => places.some((p) => p.type === type);
  return {
    tab: has('on') && (has('off') || has('rink')), rinks: has('rink'), big: places.some((p) => p.hectares),
  };
}

/** The filters without those this city hides, which could otherwise empty its list. */
export function filtersFor(places, filters) {
  const hidden = Object.entries(controlsFor(places)).filter(([, shown]) => !shown);
  return { ...filters, ...Object.fromEntries(hidden.map(([key]) => [key, DEFAULT_FILTERS[key]])) };
}

/** Which place types the tab and the rinks chip let through, for the map legend. */
export function typesShown({ tab, rinks }) {
  return { off: tab !== 'on', rink: tab !== 'on' && rinks, on: tab !== 'off' };
}

/** The filter change that shows or hides one type. Hiding the last one shows the others. */
export function toggleType(filters, type) {
  const shown = typesShown(filters)[type];
  if (type === 'off') return { tab: shown ? 'on' : 'all' };
  if (type === 'on') return { tab: shown ? 'off' : 'all' };
  return shown ? { rinks: false } : { rinks: true, tab: filters.tab === 'on' ? 'all' : filters.tab };
}

const TYPE_ORDER = ['off', 'rink', 'on'];
const TYPES = {
  off: { letter: 'O', label: 'Off-leash area' },
  rink: { letter: 'R', label: 'Seasonal rink' },
  on: { letter: 'L', label: 'On-leash park' },
};

// Saved filters may be old or damaged: keep only values of the expected kind.
export function normalizeFilters(raw) {
  const filters = { ...DEFAULT_FILTERS };
  for (const key of Object.keys(filters)) {
    if (typeof raw?.[key] === typeof filters[key]) filters[key] = raw[key];
  }
  if (!['all', 'off', 'on'].includes(filters.tab)) filters.tab = 'all';
  return filters;
}

// Ignores case, accents and punctuation, so "kings" and a phone's curly "King’s" both match.
const fold = (text) => text.normalize('NFD').replace(/[\p{M}'’.]/gu, '').toLowerCase();

export function filterPlaces(places, filters, savedIds, city, now = new Date()) {
  const words = fold(filters.search).split(/\s+/).filter(Boolean);
  return places.filter((p) => {
    if (filters.tab === 'off' && p.type === 'on') return false;
    if (filters.tab === 'on' && p.type !== 'on') return false;
    if (!filters.rinks && p.type === 'rink') return false;
    if (filters.fenced && p.fenced !== true) return false;
    if (filters.big && !(p.hectares >= 4)) return false;
    if (filters.smallDog && !p.small_dog_area) return false;
    if (filters.openNow && !openStatus(p, city, now)?.open) return false;
    if (filters.saved && !savedIds.has(p.id)) return false;
    const text = fold([p.name, p.address, p.area].filter(Boolean).join(' '));
    return words.every((w) => text.includes(w));
  }).sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)
    || a.name.localeCompare(b.name, 'en'));
}

export function countLabel(visible) {
  const off = visible.filter((p) => p.type !== 'on').length;
  return `${visible.length} ${visible.length === 1 ? 'place' : 'places'}${off ? ` · ${off} off-leash` : ''}`;
}

export function directionsUrl(place) {
  return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}&travelmode=walking`;
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(Boolean));
  return node;
}

function chips(place, isSaved, city) {
  const status = openStatus(place, city);
  const chip = (text, extra = '') => el('span', { className: `tag ${extra}` }, text);
  return el('span', { className: 'tags' },
    status && chip(status.label, status.open ? 'tag-good' : 'tag-warn'),
    place.fenced === true && chip('Fenced'),
    place.fenced === 'partial' && chip('Partly fenced'),
    place.fenced === 'puppy' && chip('Puppy pen'),
    place.lit && chip('Lit'),
    place.hectares && chip(`${place.hectares} ha`),
    place.small_dog_area && chip('Small-dog area'),
    isSaved && chip('★ Saved'));
}

const badge = (place) => el('span', { className: `badge badge-${place.type}`, 'aria-hidden': 'true' },
  TYPES[place.type].letter);

function sizeText(place) {
  if (place.hectares) return `${place.hectares} ha`;
  if (place.fenced === true) return 'Fenced';
  if (place.fenced === 'partial') return 'Partly fenced';
  return place.fenced === false ? 'Open, no fence' : 'Not listed';
}

export function createList({ onFilters, onSelect, onToggleSave }) {
  const $ = (id) => document.getElementById(id);
  const browse = $('browse');
  const detail = $('place-detail');
  const list = $('place-list');
  const search = $('search');
  const tabs = document.querySelectorAll('[data-tab]');
  const toggles = document.querySelectorAll('[data-filter]');

  search.addEventListener('input', () => onFilters({ search: search.value }));
  tabs.forEach((b) => b.addEventListener('click', () => onFilters({ tab: b.dataset.tab })));
  toggles.forEach((b) => b.addEventListener('click', () => {
    onFilters({ [b.dataset.filter]: b.getAttribute('aria-pressed') !== 'true' });
  }));
  list.addEventListener('click', (e) => {
    const card = e.target.closest('[data-key]');
    if (card) onSelect(card.dataset.key);
  });
  // On #explore, not the panel: clicking plain text in the panel moves focus up to it.
  $('explore').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !detail.hidden) onSelect(null);
  });

  // A filter may have removed the card: then take the first card, or "Clear filters".
  const focusCard = (id) => (list.querySelector(`[data-key="${CSS.escape(id)}"]`)
    ?? list.querySelector('button'))?.focus();

  function renderList(visible, filters, savedIds, city) {
    const focusedId = list.contains(document.activeElement) && document.activeElement.dataset.key;
    if (search.value !== filters.search) search.value = filters.search;
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === filters.tab)));
    toggles.forEach((b) => b.setAttribute('aria-pressed', String(filters[b.dataset.filter])));
    $('place-count').textContent = countLabel(visible);
    list.replaceChildren(...visible.map((p) => el('li', {},
      el('button', { type: 'button', className: 'card', 'data-key': p.id },
        badge(p),
        el('span', { className: 'card-text' },
          el('span', { className: 'card-name' }, p.name),
          el('span', { className: 'card-meta' }, `${TYPES[p.type].label} · ${p.area ?? p.address}`),
          chips(p, savedIds.has(p.id), city))))));
    if (!visible.length) {
      const clear = el('button', { type: 'button', className: 'btn btn-primary' }, 'Clear filters');
      clear.addEventListener('click', () => {
        onFilters(DEFAULT_FILTERS);
        search.focus();
      });
      list.append(el('li', { className: 'empty' },
        el('p', {}, 'No parks match. Your pup is judging you.'), clear));
    }
    if (focusedId) focusCard(focusedId);
  }

  function renderDetail(place, isSaved, city) {
    const back = el('button', { type: 'button', className: 'btn btn-back' }, '← All places');
    back.addEventListener('click', () => onSelect(null));

    const saveButton = el('button', { type: 'button', className: 'btn' });
    const showSaved = (saved) => { saveButton.textContent = saved ? '★ Saved' : '☆ Save'; };
    showSaved(isSaved);
    saveButton.addEventListener('click', () => showSaved(onToggleSave(place.id)));

    const tile = (term, value) => el('div', { className: 'tile' }, el('dt', {}, term), el('dd', {}, value));
    detail.replaceChildren(...[
      back,
      el('div', { className: 'detail-head' }, badge(place),
        el('div', {},
          el('h2', { tabIndex: -1 }, place.name),
          el('p', { className: 'card-meta' }, TYPES[place.type].label))),
      el('p', {}, [place.address, !place.address.includes(place.area) && place.area]
        .filter(Boolean).join(' · ')),
      chips(place, false, city),
      el('dl', { className: 'tiles' },
        tile('Leash rule', leashRule(place, city)), tile('Size', sizeText(place))),
      place.restrictions && el('p', {}, el('strong', {}, 'Restrictions: '), place.restrictions),
      place.notes && el('p', {}, place.notes),
      place.type !== 'on' && el('p', { className: 'reminder' },
        'Leash on outside the posted boundary. Keep a leash in hand inside it.'),
      place.approx && el('p', { className: 'card-meta' },
        'Approximate location. Check the address before you go.'),
      el('div', { className: 'detail-actions' },
        el('a', { className: 'btn btn-primary', href: directionsUrl(place), target: '_blank', rel: 'noopener' },
          'Directions', el('span', { className: 'visually-hidden' }, ' (opens in a new tab)')),
        saveButton),
    ].filter(Boolean));
  }

  return {
    renderList,
    // Swaps the panel between the list and one place, and moves focus with it.
    showDetail(place, isSaved, city) {
      renderDetail(place, isSaved, city);
      browse.hidden = true;
      detail.hidden = false;
      const heading = detail.querySelector('h2');
      const stacked = matchMedia('(max-width: 959px)').matches;
      heading.focus({ preventScroll: stacked });
      // The sheet is below the map here: stop as soon as the name shows, so the map stays in view.
      if (stacked) heading.scrollIntoView({ block: 'end' });
    },
    hideDetail(previousId) {
      detail.hidden = true;
      browse.hidden = false;
      focusCard(previousId);
    },
    updateDetailStatus(place, city) {
      detail.querySelector('.tags')?.replaceWith(chips(place, false, city));
      // Seasonal hours can change overnight. Leave the tile alone otherwise, so it isn't read out again.
      const rule = detail.querySelector('dd');
      if (rule && rule.textContent !== leashRule(place, city)) rule.textContent = leashRule(place, city);
    },
    showError() {
      $('place-count').textContent = '';
      list.replaceChildren(el('li', { className: 'empty' },
        el('p', {}, "The places didn't load. Check your connection and reload the page.")));
    },
  };
}
