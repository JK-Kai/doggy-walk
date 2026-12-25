import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../css/style.css');
const plan = read('../plan.md');

test('head: title, description, fonts, stylesheet, module script', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Leashline: Winnipeg off-leash dog parks (&|&amp;) dog walks map<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]*Winnipeg[^"]*">/);
  assert.ok(html.includes('family=Fredoka:wght@600;700&family=Nunito:wght@400;600;800'));
  assert.ok(html.includes('href="css/style.css"'));
  assert.ok(html.includes('<script type="module" src="js/app.js"></script>'));
});

test('nav links point at focusable sections; key elements exist', () => {
  for (const id of ['explore', 'rules', 'rinks', 'about']) {
    assert.ok(html.includes(`href="#${id}"`), `nav link #${id}`);
    assert.match(html, new RegExp(`<section id="${id}"[^>]*tabindex="-1"`), `target #${id}`);
  }
  for (const id of ['map', 'places-panel', 'search', 'near-me']) {
    assert.ok(html.includes(`id="${id}"`), `#${id}`);
  }
});

test('hero stats and place count', () => {
  for (const s of ['16 off-leash areas', '9 seasonal rinks', '20 on-leash parks']) {
    assert.ok(html.includes(s), s);
  }
  assert.match(html, /<p id="place-count">45 places<\/p>/);
});

test('rules: six cards, City link, 311', () => {
  assert.equal((html.match(/class="rule-card"/g) || []).length, 6);
  assert.ok(html.includes('https://legacy.winnipeg.ca/publicworks/parks/off-leash-dog-areas-locations.stm'));
  assert.ok(html.includes('311'));
});

test('rinks table lists all 9 rinks from plan.md section 5.2', () => {
  const sec = plan.split('**Seasonal off-leash rinks (type')[1].split('Rink note')[0];
  const rows = [...sec.matchAll(/^\| [a-z-]+ \| ([^|]+) \| ([^|]+) \|/gm)];
  rows.shift(); // header row
  assert.equal(rows.length, 9);
  const table = html.split('<table class="rink-table">')[1].split('</table>')[0];
  for (const [, name, addr] of rows) {
    assert.ok(table.includes(name.trim()), name);
    assert.ok(table.includes(addr.trim()), addr);
  }
});

test('attribution, disclaimer and issues link', () => {
  for (const s of ['OpenStreetMap', 'OpenFreeMap', 'Not an official City of Winnipeg site',
    'https://github.com/JK-Kai/doggy-walk/issues']) {
    assert.ok(html.includes(s), s);
  }
});

const root = css.match(/:root\s*{[^}]*}/)[0];

test(':root has every palette token and color-scheme', () => {
  const tokens = {
    sun: '#FFC83D', 'sun-deep': '#F5A400', coral: '#FF6B57', grape: '#8B5CF6',
    leaf: '#1FB57A', sky: '#4CC3FF', cream: '#FFF8E8', paper: '#FFFFFF',
    ink: '#2A1E3B', 'ink-2': '#5E5470', line: '#F0E3C4', good: '#1FB57A',
    'good-bg': '#DDF7EC', warn: '#C27A00', 'warn-bg': '#FFF0C9',
  };
  for (const [k, v] of Object.entries(tokens)) {
    assert.ok(root.includes(`--${k}: ${v};`), `--${k}`);
  }
  assert.ok(root.includes('--shadow: 0 3px 0 rgb(42 30 59 / .18)'));
  assert.ok(root.includes('color-scheme: light'));
});

test('no colour literals outside :root', () => {
  const rest = css.replace(root, '');
  assert.doesNotMatch(rest, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(rest, /\b(rgba?|hsla?)\(/);
});

test('media queries and reduced motion', () => {
  assert.ok(css.includes('@media (min-width: 960px)'));
  const m = css.match(/@media \(prefers-reduced-motion: reduce\)\s*{[\s\S]*$/);
  assert.ok(m);
  assert.match(m[0], /\.ball\s*{[^}]*animation:\s*none/);
});

test('no font-size below 13px', () => {
  for (const [, n, unit] of css.matchAll(/font-size:\s*([\d.]+)(px|rem|em)/g)) {
    const px = unit === 'px' ? Number(n) : Number(n) * 16;
    assert.ok(px >= 13, `font-size ${n}${unit}`);
  }
});

test('content links have a 44px tap area without breaking the sentence', () => {
  const rule = css.match(/\.content a\s*{([^}]*)}/);
  assert.ok(rule, 'a `.content a` rule exists');
  const body = rule[1];
  assert.doesNotMatch(body, /display:\s*(inline-block|block|flex)\b/);
  const pad = (side) => {
    const block = body.match(/padding-block:\s*([\d.]+)px(?:\s+([\d.]+)px)?/);
    if (block) return side === 'top' ? Number(block[1]) : Number(block[2] ?? block[1]);
    const m = body.match(new RegExp(`padding-${side}:\\s*([\\d.]+)px`));
    return m ? Number(m[1]) : 0;
  };
  assert.ok(pad('top') >= 13, `padding-top ${pad('top')}px`);
  assert.ok(pad('bottom') >= 13, `padding-bottom ${pad('bottom')}px`);
  // Without position: relative the next line paints over the bottom padding and the tap area shrinks to about 37px.
  assert.match(body, /position:\s*relative/);
  // The focus ring hugs the text: a focus rule shrinks the padding back to 2px.
  const focus = css.match(/\.content a:focus-visible\s*{([^}]*)}/);
  assert.ok(focus, 'a `.content a:focus-visible` rule exists');
  const fpad = focus[1].match(/padding-block:\s*([\d.]+)px/);
  assert.ok(fpad && Number(fpad[1]) <= 2, 'focus padding is 2px or less');
});
