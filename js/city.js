// Which city to show, and its copy on the page.
import { controlsFor, el } from './list.js';

const DEFAULT_CITY = 'winnipeg';

/** The city named by ?city= in `search`, else the last one chosen. Winnipeg when that isn't in the list. */
export function pickCity(cities, search, lastId) {
  const id = new URLSearchParams(search).get('city') ?? lastId;
  return cities.find((c) => c.id === id) ?? cities.find((c) => c.id === DEFAULT_CITY);
}

const link = ({ text, href }) => (href ? el('a', { href }, text) : text);

/** Puts the city's copy, counts and rinks on the page, and hides what it has no places for. */
export function showCity(city, places) {
  const $ = (selector) => document.querySelector(selector);
  const ofType = (type) => places.filter((p) => p.type === type);

  document.title = city.copy.title;
  $('meta[name="description"]').setAttribute('content', city.copy.description);
  document.querySelectorAll('[data-copy]').forEach((node) => {
    node.textContent = city.copy[node.dataset.copy];
  });
  document.querySelectorAll('.rule-card p').forEach((node, i) => { node.textContent = city.rules[i]; });

  $('#official-page').textContent = city.official_page.text;
  $('#official-page').setAttribute('href', city.official_page.href);
  $('.sources').replaceChildren(...city.sources.map((source) => el('li', {}, link(source))));
  $('#attribution').replaceChildren(...city.attribution.flatMap((credit, i) => (
    i ? [' · ', link(credit)] : [link(credit)])));

  $('.stats').replaceChildren(...[['off', 'off-leash areas'], ['rink', 'seasonal rinks'], ['on', 'on-leash parks']]
    .filter(([type]) => ofType(type).length)
    .map(([type, text]) => el('li', { className: 'sticker' }, `${ofType(type).length} ${text}`)));
  $('.rink-table tbody').replaceChildren(...ofType('rink').map((p) => el('tr', {},
    el('td', { 'data-label': 'Name' }, p.name),
    el('td', { 'data-label': 'Address' }, p.address))));

  const shown = controlsFor(places);
  const show = (selector, visible) => document.querySelectorAll(selector)
    .forEach((node) => node.toggleAttribute('hidden', !visible));
  show('.tabs', shown.tab);
  show('[data-filter="big"]', shown.big);
  show('#rinks, #rinks + .paw-divider, #site-nav a[href="#rinks"], [data-filter="rinks"]', shown.rinks);
}
