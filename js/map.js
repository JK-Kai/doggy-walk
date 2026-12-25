// MapLibre setup: basemap, recolouring, sticker pins, controls and legend.
// Knows nothing about the list. app.js passes selections and visible ids both ways.

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_TIMEOUT_MS = 8000;
const PARK_ZOOM = 15;
const FLY_MS = 600;
const SVG_NS = 'http://www.w3.org/2000/svg';

export const FALLBACK_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

// Each type has its own letter badge, so colour is never the only signal.
export const TYPES = {
  off: { label: 'Off-leash', badge: '' },
  rink: { label: 'Seasonal rink', badge: 'R' },
  on: { label: 'On-leash', badge: 'L' },
};

// The deferred MapLibre script runs after this module, so its events can't be missed here.
const script = globalThis.document?.getElementById('maplibre-js');
const maplibreReady = new Promise((resolve, reject) => {
  if (globalThis.maplibregl) resolve();
  else if (script) {
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('MapLibre did not load')));
  } else reject(new Error('MapLibre script tag is missing'));
});
maplibreReady.catch(() => {}); // createMap reports it

/** The colour change for one basemap layer, as [paint property, value], or null to leave it. */
export function layerColour({ id = '', type }) {
  if (type === 'background') return ['background-color', '#FFF6DF'];
  if (type === 'fill') {
    if (id.includes('building')) return ['fill-color', '#F6E7C8'];
    if (id.includes('water')) return ['fill-color', '#BDE8FF'];
    if (/wood|forest/.test(id)) return ['fill-color', '#B5E8AE'];
    if (/park|grass/.test(id) && !id.includes('parking')) return ['fill-color', '#CFF2C9'];
  }
  if (type === 'fill-extrusion' && id.includes('building')) return ['fill-extrusion-color', '#F6E7C8'];
  if (type === 'line') {
    if (id.includes('waterway')) return ['line-color', '#8FD6FF'];
    if (/motorway|trunk|primary|secondary/.test(id) && !id.includes('casing')) return ['line-color', '#FFE08A'];
  }
  return null;
}

export function recolour(map) {
  for (const layer of map.getStyle()?.layers ?? []) {
    const change = layerColour(layer);
    if (!change) continue;
    try { map.setPaintProperty(layer.id, ...change); } catch { /* keep the style's own colour */ }
  }
}

/** A fixed tilt from -6 to 6 degrees, always the same for the same id. */
export function pinTilt(id) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % 13 - 6;
}

/** [[west, south], [east, north]] around every place. */
export function boundsOf(places) {
  const lons = places.map((p) => p.lon);
  const lats = places.map((p) => p.lat);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function sticker(type) {
  const face = el('span', 'pin-face');
  face.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', '#p1'); // the paw in index.html's first divider
  svg.append(use);
  face.append(svg);
  if (TYPES[type].badge) face.append(el('span', 'pin-badge', TYPES[type].badge));
  return face;
}

function createPin(place, onSelect) {
  const pin = el('button', `pin pin-${place.type}`);
  pin.type = 'button';
  pin.dataset.id = place.id;
  pin.setAttribute('aria-label', `${place.name}, ${TYPES[place.type].label}`);
  pin.setAttribute('aria-pressed', 'false');
  if (place.type === 'off' && place.hectares >= 8) pin.classList.add('pin-big');
  const face = sticker(place.type);
  face.style.setProperty('--tilt', `${pinTilt(place.id)}deg`);
  pin.append(face);
  pin.addEventListener('click', (e) => {
    e.stopPropagation();
    onSelect(place.id);
  });
  return pin;
}

export function createLegend(places, onTypeToggle) {
  const types = Object.entries(TYPES).filter(([type]) => places.some((p) => p.type === type));
  const legend = el('div', 'map-legend');
  legend.setAttribute('role', 'group');
  legend.setAttribute('aria-label', types.length > 1 ? 'Show or hide place types' : 'Map key');
  const buttons = {};
  for (const [type, { label }] of types) {
    if (types.length === 1) { // nothing to switch between, so not a button
      const item = el('span', `legend-item pin-${type}`);
      item.append(sticker(type), el('span', '', label));
      legend.append(item);
      break;
    }
    const button = el('button', `legend-item pin-${type}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'true');
    button.append(sticker(type), el('span', '', label));
    button.addEventListener('click', () => onTypeToggle(type));
    buttons[type] = button;
    legend.append(button);
  }
  return { legend, buttons };
}

class FitCityControl {
  constructor(fit) { this.fit = fit; }
  onAdd() {
    this.node = el('div', 'maplibregl-ctrl maplibregl-ctrl-group');
    const button = el('button', 'fit-city');
    button.type = 'button';
    button.title = 'Fit city';
    button.setAttribute('aria-label', 'Fit city');
    button.addEventListener('click', this.fit);
    const icon = document.createElementNS(SVG_NS, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const corners = document.createElementNS(SVG_NS, 'path');
    corners.setAttribute('d', 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
    icon.append(corners);
    button.append(icon);
    this.node.append(button);
    return this.node;
  }
  onRemove() { this.node.remove(); }
}

/**
 * Draws the map in `container`, starting at `center` ([lon, lat]). Resolves to its controls, or rejects if it can't start.
 * onSelect(id) and onTypeToggle(type) report what the person did; nothing changes on the
 * map until app.js calls back in. onFallback() runs when the plain OSM map takes over.
 */
export async function createMap({ container, center, places, onSelect, onTypeToggle, onFallback }) {
  await maplibreReady;
  const { maplibregl } = globalThis;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 959px)');
  const city = boundsOf(places);

  const map = new maplibregl.Map({
    container,
    style: STYLE_URL,
    center,
    zoom: 10,
    cooperativeGestures: narrow.matches,
    attributionControl: { compact: true },
  });
  narrow.addEventListener('change', () => {
    map.cooperativeGestures[narrow.matches ? 'enable' : 'disable']();
  });

  // Before the pins in the page, so Tab reaches the controls and legend without passing every pin.
  const { legend, buttons } = createLegend(places, onTypeToggle);
  container.prepend(container.querySelector('.maplibregl-control-container'), legend);

  // Room for the controls, and for the legend: along the bottom, or at the left on a sideways phone.
  const padding = () => {
    const legendSpans = legend.offsetWidth > container.clientWidth / 2;
    return {
      top: 40, left: narrow.matches && !legendSpans ? 190 : 40, right: 80, bottom: legendSpans ? 160 : 80,
    };
  };
  const fitCity = (animate = true) => map.fitBounds(city, {
    padding: padding(),
    duration: animate && !reducedMotion.matches ? FLY_MS : 0,
  });
  fitCity(false);

  // Basemap: recolour it when it arrives, or swap to plain OSM tiles if it doesn't.
  let settled = false;
  const fallBack = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    map.setStyle(FALLBACK_STYLE, { diff: false });
    onFallback?.();
  };
  const timer = setTimeout(fallBack, STYLE_TIMEOUT_MS);
  map.on('style.load', () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    recolour(map);
  });
  map.on('error', fallBack); // ignored once a style has loaded

  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ fitBoundsOptions: { maxZoom: 13 } }), 'top-right');
  map.addControl(new FitCityControl(() => fitCity()), 'top-right');

  // Tabbing to a pin that is off the map, or under the legend or controls, brings it into view.
  function reveal({ lon, lat }) {
    const { x, y } = map.project([lon, lat]);
    const { top, left, right, bottom } = padding();
    const clearOfLegend = x > legend.offsetLeft + legend.offsetWidth + 22 || y < legend.offsetTop - 22;
    if (clearOfLegend && x >= left && x <= container.clientWidth - right
      && y >= top && y <= container.clientHeight - bottom) return;
    map.easeTo({ center: [lon, lat], duration: reducedMotion.matches ? 0 : FLY_MS });
    // The browser may have scrolled the page towards where the pin was.
    container.scrollIntoView({ block: 'nearest' });
  }

  const byId = new Map(places.map((place) => {
    const pin = createPin(place, onSelect);
    pin.addEventListener('focus', () => { if (pin.matches(':focus-visible')) reveal(place); });
    new maplibregl.Marker({ element: pin }).setLngLat([place.lon, place.lat]).addTo(map);
    return [place.id, { place, pin }];
  }));

  const popup = new maplibregl.Popup({
    closeButton: false, closeOnClick: false, focusAfterOpen: false, offset: 26, maxWidth: '240px',
  });
  let selected = null;

  function showPopup() {
    const entry = byId.get(selected);
    if (!entry || entry.pin.hidden) { popup.remove(); return; }
    const body = el('div', 'map-popup');
    body.append(el('strong', '', entry.place.name), el('span', '', TYPES[entry.place.type].label));
    popup.setLngLat([entry.place.lon, entry.place.lat]).setDOMContent(body).addTo(map);
  }

  return {
    setVisible(ids) {
      const visible = new Set(ids);
      for (const [id, { pin }] of byId) pin.hidden = !visible.has(id);
      showPopup();
    },
    select(id, { fly = false } = {}) {
      selected = id;
      for (const [key, { pin }] of byId) pin.setAttribute('aria-pressed', String(key === id));
      showPopup();
      const entry = byId.get(id);
      if (!entry || !fly) return;
      const view = { center: [entry.place.lon, entry.place.lat], zoom: PARK_ZOOM };
      if (reducedMotion.matches) map.jumpTo(view);
      else map.flyTo({ ...view, duration: FLY_MS });
    },
    highlight(id) {
      for (const [key, { pin }] of byId) pin.classList.toggle('is-highlighted', key === id);
    },
    setTypes(shown) {
      for (const [type, button] of Object.entries(buttons)) {
        button.setAttribute('aria-pressed', String(Boolean(shown[type])));
      }
    },
  };
}
