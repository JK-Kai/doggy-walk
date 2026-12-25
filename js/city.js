// Which city to show, and its copy on the page.
import { el } from './list.js';

const DEFAULT_CITY = 'winnipeg';

/** The city named by ?city= in `search`, or Winnipeg when it is missing or not in the list. */
export function pickCity(cities, search) {
  const id = new URLSearchParams(search).get('city');
  return cities.find((c) => c.id === id) ?? cities.find((c) => c.id === DEFAULT_CITY);
}

const link = ({ text, href }) => (href ? el('a', { href }, text) : text);

/** Puts the city's copy, counts and rinks on the page. */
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

  $('.stats').replaceChildren(...[
    `${ofType('off').length} off-leash areas`,
    `${ofType('rink').length} seasonal rinks`,
    `${ofType('on').length} on-leash parks`,
  ].map((text) => el('li', { className: 'sticker' }, text)));
  $('.rink-table tbody').replaceChildren(...ofType('rink').map((p) => el('tr', {},
    el('td', { 'data-label': 'Name' }, p.name),
    el('td', { 'data-label': 'Address' }, p.address))));
}
