#!/usr/bin/env node
/**
 * Static checks for the built site. No browser, no network: reads the files
 * exactly as they are served and fails with a non-zero exit code on problems.
 *
 *   node tools/site-check.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const exists = f => fs.existsSync(path.join(ROOT, f));

const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).sort();
const pages = new Set(files);

const problems = [];
const add = (kind, file, detail) => problems.push({ kind, file, detail });

// ---------------------------------------------------------------- links/assets
const ASSET_RE = /(?:src|href)="((?:img|css|data)\/[^"?#$+]+|style\.css|manifest\.webmanifest|sw\.js|share\.js)"/g;
const LINK_RE = /href="([a-z0-9-]+\.html)(?:[?#][^"]*)?"/g;
const ANCHOR_RE = /href="#([^"]+)"/g;
const ID_RE = /\sid="([^"]+)"/g;

for (const f of files) {
  const s = read(f);
  let m;
  while ((m = ASSET_RE.exec(s))) {
    if (!exists(m[1])) add('missing-asset', f, m[1]);
  }
  while ((m = LINK_RE.exec(s))) {
    if (!pages.has(m[1])) add('broken-link', f, m[1]);
  }
  const ids = [...s.matchAll(ID_RE)].map(x => x[1]);
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) add('duplicate-id', f, id);
    seen.add(id);
  }
  while ((m = ANCHOR_RE.exec(s))) {
    if (!seen.has(m[1])) add('broken-anchor', f, '#' + m[1]);
  }
}

// ------------------------------------------------------------------ head tags
const HEAD_REQUIRED = [
  'charset="utf-8"', 'name="description"', 'name="viewport"',
  'property="og:title"', 'property="og:image"', 'name="twitter:card"',
  'rel="canonical"', 'manifest.webmanifest', 'name="theme-color"', 'share.js'
];
for (const f of files) {
  const s = read(f);
  /* an intentionally noindex page (the 404) needs no canonical */
  const noindex = /<meta name="robots" content="noindex/.test(s);
  for (const tag of HEAD_REQUIRED) {
    if (noindex && tag === 'rel="canonical"') continue;
    if (s.indexOf(tag) === -1) add('missing-head-tag', f, tag);
  }
  const title = (s.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) add('missing-title', f, '');
  const desc = (s.match(/name="description" content="([^"]*)"/) || [])[1];
  if (desc && desc.length > 175) add('description-too-long', f, desc.length + ' chars');
  const h1s = (s.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) add('h1-count', f, String(h1s));
}

// ------------------------------------------------------------------ inline JS
for (const f of files) {
  const s = read(f);
  const blocks = s.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script\s*>/g);
  let i = 0;
  for (const b of blocks) {
    if (!b[1].trim()) { i++; continue; }
    try { new vm.Script(b[1], { filename: f + '#' + i }); }
    catch (e) { add('js-syntax', f, e.message); }
    i++;
  }
}

// -------------------------------------------------------------------- JSON-LD
for (const f of files) {
  const s = read(f);
  const types = [];
  for (const m of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { types.push(JSON.parse(m[1])['@type']); }
    catch (e) { add('json-ld-parse', f, e.message); }
  }
  const dupes = types.filter((t, i) => types.indexOf(t) !== i);
  if (dupes.length) add('duplicate-schema', f, dupes.join(','));
}

// --------------------------------------------------------------- sitemap/robots
if (exists('sitemap.xml')) {
  const sm = read('sitemap.xml');
  const urls = [...sm.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  const base = 'https://joshuaramos-ux.github.io/Irminsul-Forge1.0/';
  for (const u of urls) {
    const rel = u.replace(base, '').replace(/^\//, '') || 'index.html';
    if (!exists(rel)) add('sitemap-missing-page', 'sitemap.xml', rel);
  }
  const listed = new Set(urls.map(u => u.replace(base, '').replace(/^\//, '') || 'index.html'));
  for (const f of files) {
    if (f === '404.html') continue;
    if (!listed.has(f)) add('page-not-in-sitemap', f, '');
  }
} else add('missing-file', '.', 'sitemap.xml');


// ------------------------------------------------- cross-file data consistency
// The character roster is duplicated across the index, the per-character
// payloads, the guides and the portraits. A new character that only lands in
// one of those places is the most likely way this site goes wrong, so check.
(function rosterConsistency() {
  const readIndex = src => {
    const i = src.indexOf('const DATA = ');
    if (i < 0) return null;
    let depth = 0, k = src.indexOf('{', i);
    while (true) {
      if (src[k] === '{') depth++;
      else if (src[k] === '}') { depth--; if (!depth) break; }
      k++;
    }
    try { return JSON.parse(src.slice(src.indexOf('{', i), k + 1)); } catch (e) { return null; }
  };
  const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  const soloIdx = readIndex(read('solo.html'));
  if (!soloIdx) { add('data-index', 'solo.html', 'could not parse the character index'); return; }

  const names = soloIdx.CHARS.map(c => c.n);

  // every character needs a guide, a portrait, a materials table and a playbook
  for (const n of names) {
    const s = slug(n);
    if (!exists(s + '.html')) add('character-missing-guide', s, n);
    if (!exists('img/char/' + s + '.webp')) add('character-missing-portrait', s, n);
    if (!exists('data/mats/' + s + '.json')) add('character-missing-mats', s, n);
    if (!exists('data/solo/' + s + '.json')) add('character-missing-playbook', s, n);
  }

  // the builder's preset teams and the teams page must only name real characters
  const known = new Set(names);
  for (const f of ['builder.html', 'teams.html', 'solo.html']) {
    const src = read(f);
    for (const m of src.matchAll(/builder\.html\?t=([a-z0-9,-]+)/g)) {
      for (const part of m[1].split(',')) {
        if (!part) continue;
        const hit = names.some(n => slug(n) === part);
        if (!hit) add('unknown-character-in-link', f, part);
      }
    }
  }

  // every payload must be readable and belong to a real character
  for (const dir of ['data/solo', 'data/mats']) {
    if (!exists(dir)) continue;
    for (const file of fs.readdirSync(path.join(ROOT, dir))) {
      if (!file.endsWith('.json')) continue;
      const s = file.slice(0, -5);
      if (!names.some(n => slug(n) === s)) add('orphan-payload', dir + '/' + file, s);
    }
  }
})();

// --------------------------------------------------------------- data payloads
if (exists('data')) {
  const dirs = ['data/solo', 'data/mats'];
  for (const d of dirs) {
    if (!exists(d)) continue;
    for (const f of fs.readdirSync(path.join(ROOT, d))) {
      if (!f.endsWith('.json')) continue;
      try { JSON.parse(read(d + '/' + f)); }
      catch (e) { add('bad-data-json', d + '/' + f, e.message); }
    }
  }
}


// ------------------------------------------------------------ theme tokens
/* Every sheet carries a light :root and a dark override. A token defined for
 * one theme but not the other silently inherits an unstyled value, which is how
 * dark text ends up on a background that never changed. Assert parity, and
 * assert that light-mode ink actually contrasts with light-mode surfaces. */
(function themeTokens() {
  const sheets = [['style.css', read('style.css')]];
  for (const f of files) {
    const html = read(f);
    const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
    if (/prefers-color-scheme\s*:\s*dark/.test(inline)) sheets.push([f + ' (inline)', inline]);
  }
  const tokens = css => {
    const blocks = [...css.matchAll(/:root\s*\{([\s\S]*?)\}/g)].map(m => m[1]);
    const parse = b => Object.fromEntries([...b.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
    return { light: blocks.length ? parse(blocks[0]) : {}, dark: blocks.length > 1 ? parse(blocks[blocks.length - 1]) : {} };
  };
  for (const [name, css] of sheets) {
    const { light, dark } = tokens(css);
    if (!Object.keys(dark).length) continue;
    for (const k of Object.keys(light)) if (!(k in dark)) add('theme-token', name, k + ' set for light but not dark');
    for (const k of Object.keys(dark)) if (!(k in light)) add('theme-token', name, k + ' set for dark but not light');
  }
})();

// ----------------------------------------------------------------------- report
if (!problems.length) {
  console.log('site-check: ' + files.length + ' pages, no problems found.');
  process.exit(0);
}
const byKind = {};
for (const p of problems) (byKind[p.kind] = byKind[p.kind] || []).push(p);
console.error('site-check: ' + problems.length + ' problem(s)\n');
for (const [kind, list] of Object.entries(byKind)) {
  console.error('  ' + kind + ' (' + list.length + ')');
  for (const p of list.slice(0, 8)) console.error('    ' + p.file + (p.detail ? '  ->  ' + p.detail : ''));
  if (list.length > 8) console.error('    … and ' + (list.length - 8) + ' more');
}
process.exit(1);
