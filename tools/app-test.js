#!/usr/bin/env node
/**
 * Behavioural checks for the two interactive builders. Runs them in jsdom with
 * fetch stubbed to the real files on disk, and asserts the things that have
 * actually broken before: the wrap container, the picker, the tracker, and the
 * on-demand data loading.
 *
 *   node tools/app-test.js            (needs `npm i jsdom`)
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail) => {
  if (ok) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (detail ? '  ->  ' + detail : '')); }
};

let fetches = [];
function stubFetch(window) {
  window.fetch = url => {
    const rel = String(url).replace(/^https?:\/\/[^/]+\//, '').replace(/^\.?\//, '');
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p)) {
      fetches.push(rel);
      const body = fs.readFileSync(p, 'utf8');
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(body)), text: () => Promise.resolve(body) });
    }
    return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error('404')), text: () => Promise.resolve('') });
  };
}

/* jsdom does not fetch external stylesheets, so a page relying on <link
 * rel=stylesheet> would compute as unstyled and any layout/colour check on it
 * would pass vacuously. Inline local sheets before parsing. */
function inlineLocalCss(html) {
  return html.replace(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi, tag => {
    const href = (tag.match(/href=["']([^"']+)["']/) || [])[1];
    if (!href || /^https?:|^\/\//.test(href)) return tag;
    const p = path.join(ROOT, href);
    if (!fs.existsSync(p)) return tag;
    return '<style>' + fs.readFileSync(p, 'utf8') + '</style>';
  });
}

async function open(file, query, setup, opts) {
  const dark = !!(opts && opts.dark);
  const dom = new JSDOM(inlineLocalCss(fs.readFileSync(path.join(ROOT, file), 'utf8')), {
    url: 'https://x.test/' + file + (query || ''),
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse: w => {
      stubFetch(w);
      w.matchMedia = qs => ({
        matches: dark && /dark/.test(String(qs)), media: qs,
        addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
        dispatchEvent() { return false; }
      });
      if (setup) setup(w);
    }
  });
  await new Promise(r => dom.window.addEventListener('load', r));
  await sleep(1400);
  return dom.window.document;
}


/* the two pages must never disagree about how much is left to farm */
async function crossCheck() {
  const bhtml = fs.readFileSync(path.join(ROOT, 'builder.html'), 'utf8');
  const fhtml = fs.readFileSync(path.join(ROOT, 'farm.html'), 'utf8');
  const grab = (src, name) => {
    const i = src.indexOf('function ' + name + '(');
    let depth = 0, k = src.indexOf('{', i);
    while (true) { if (src[k] === '{') depth++; else if (src[k] === '}') { depth--; if (!depth) break; } k++; }
    return src.slice(i, k + 1);
  };
  const CAPS = [20, 40, 50, 60, 70, 80, 90];
  const ASC_MORA = [20000, 40000, 60000, 80000, 100000, 120000];
  const TAL_MORA = [12500, 17500, 25000, 30000, 37500, 120000, 260000, 450000, 700000];
  const slugOf = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const cases = [
    ['Mitya', { lvl: 70, asc: false, tal: [6, 8, 6], have: { Crystalfold: 40 } }],
    ['Valeriy', { lvl: 1, asc: false, tal: [1, 1, 1], have: {} }],
    ['Bennett', { lvl: 20, asc: true, tal: [2, 4, 6], have: {} }],
    ['Skirk', { lvl: 80, asc: false, tal: [9, 9, 9], have: {} }],
    ['Nahida', { lvl: 90, asc: true, tal: [10, 10, 10], have: {} }]
  ];
  const MATS = {};
  const src = [grab(bhtml, 'ascStage'), grab(bhtml, 'addRows'), grab(bhtml, 'trackerPlan')].join('\n');
  const builderPlan = new Function('CAPS', 'ASC_MORA', 'TAL_MORA', 'matsFor', 'TRACK',
    src + '\nreturn trackerPlan;'
  )(CAPS, ASC_MORA, TAL_MORA, n => MATS[n] || null, { get: () => MATS.__st || {} });
  const model = fhtml.slice(fhtml.indexOf('const CAPS = [20'), fhtml.indexOf('/* ------------------------------------------------------------------ state */'));
  const farm = new Function(model + '\nreturn { plan, runsFor };')();
  for (const [name, st] of cases) {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/mats/' + slugOf(name) + '.json'), 'utf8')).m;
    MATS[name] = m; MATS.__st = st;
    const bp = builderPlan(name), fp = farm.plan(name, m, st);
    if (bp.stage !== fp.stage) return false;
    if (bp.ascMora + bp.talMora !== fp.ascMora + fp.talMora) return false;
    const merged = {};
    bp.ascRows.concat(bp.talRows).forEach(r => { merged[r.name] = (merged[r.name] || 0) + r.miss; });
    for (const n of Object.keys(Object.assign({}, merged, fp.rows))) {
      const a = merged[n] || 0, b = fp.rows[n] ? fp.rows[n].miss : 0;
      if (a !== b) return false;
    }
  }
  return true;
}


/* ---------- light-mode contrast ----------
 * The site follows the device colour scheme, so with no preference set the
 * light :root applies. This catches the recurring bug where a rule keeps a
 * hardcoded dark surface (or a dark background token) while the text colour
 * moves to the light-theme ink, leaving dark-on-dark text.
 *
 * Each element that paints text is compared against its *effective* background
 * (the nearest self-or-ancestor with an opaque fill, alpha >= 0.9), so a dark
 * wrapper hiding dark child text is caught as well as a dark element. Elements
 * over a gradient or image have nothing decidable and are skipped, as is light
 * text on a dark accent (text luminance > 0.5).
 */
function parseColor(v) {
  const m = String(v).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
  if (!m) return null;
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
}
function relLum(c) {
  const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function gradientStops(bgi) {
  const out = [];
  const re = /rgba?\([\d.]+,\s*[\d.]+,\s*[\d.]+(?:,\s*[\d.]+)?\)/g;
  let m;
  while ((m = re.exec(String(bgi || '')))) {
    const c = parseColor(m[0]);
    if (c && c.a >= 0.9) out.push(c);
  }
  return out;
}

/* Every candidate background painted behind this element's text: an opaque
 * background-color, or — when the fill is a gradient, as .card and .btn.primary
 * are — each of its stops. Walks ancestors until one of them paints. */
function surfacesBehind(win, el) {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const st = win.getComputedStyle(n);
    const bg = parseColor(st.backgroundColor);
    if (bg && bg.a >= 0.9) return [bg];
    const stops = gradientStops(st.backgroundImage);
    if (stops.length) return stops;
  }
  return [];
}

/* The site follows the device colour scheme; with no preference set the light
 * :root applies, so anything painted dark here is invisible or unreadable.
 * Catches both failure modes seen in practice: a surface left dark while the
 * text moved to light-theme ink, and an accent colour too pale on white. */
function contrastProblems(root) {
  const win = root.defaultView || root.ownerDocument.defaultView;
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!ownText) continue;
    const st = win.getComputedStyle(el);
    const fg = parseColor(st.color);
    if (!fg) continue;
    const bgs = surfacesBehind(win, el);
    if (!bgs.length) continue;              // over an image: nothing decidable
    const ratio = Math.min(...bgs.map(b => {
      const a = relLum(fg), c = relLum(b);
      return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
    }));
    const darkSurface = bgs.every(b => relLum(b) < 0.15);
    const label = el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).trim().split(/\s+/).join('.') : '');
    if (darkSurface && relLum(fg) < 0.5) out.push(label + ' dark-on-dark [' + st.color + ']');
    else if (ratio < 3) out.push(label + ' ' + ratio.toFixed(2) + ':1 [' + st.color + ']');
  }
  return out;
}

(async () => {
  console.log('builder.html');
  fetches = [];
  let d = await open('builder.html', '?t=mitya,valeriy');
  check('has <main class="wrap">', !!d.querySelector('main.wrap#main'));
  check('4 team slots', d.querySelectorAll('#slots .slot').length === 4, d.querySelectorAll('#slots .slot').length);
  check('presets rendered', d.querySelectorAll('#presets button').length >= 10, d.querySelectorAll('#presets button').length);
  check('analysis has text', (d.querySelector('#analysis') || { textContent: '' }).textContent.trim().length > 0);
  check('detail panel populated', (d.querySelector('#detail') || { textContent: '' }).textContent.length > 1000);
  check('material groups rendered', d.querySelectorAll('#detail .matgroup').length > 0);
  check('only the active character is fetched', fetches.length === 1 && /mitya\.json$/.test(fetches[0]), fetches.join(','));

  const share = [...d.querySelectorAll('button')].find(b => /share team/i.test(b.textContent));
  if (share) { share.click(); await sleep(400); }
  const shareOut = (d.querySelector('#shareOut') || {}).value || '';
  check('share link generated', /builder\.html\?t=/.test(shareOut), shareOut);

  console.log('\nbuilder.html tracker');
  const track = {};
  ['Mitya', 'Valeriy'].forEach(n => track[n] = { lvl: 1, asc: false, tal: [1, 1, 1], have: {} });
  fetches = [];
  d = await open('builder.html', '?t=mitya,valeriy&track=1', w => w.localStorage.setItem('irminsul:tracker', JSON.stringify(track)));
  await sleep(1200);
  check('tracker counts tracked characters', (d.querySelector('#trackerCount') || {}).textContent === '2', (d.querySelector('#trackerCount') || {}).textContent);
  check('tracker body rendered', (d.querySelector('#trackerBody') || { textContent: '' }).textContent.length > 500);
  check('tracked characters fetched', fetches.filter(f => /mats\//.test(f)).length >= 2, fetches.join(','));

  console.log('\nsolo.html');
  fetches = [];
  d = await open('solo.html', '?c=mitya');
  check('has <main>', !!d.querySelector('main'));
  check('single h1', d.querySelectorAll('h1').length === 1);
  check('goal lines rendered', d.querySelectorAll('.sgoals li').length > 0);
  check('only one playbook fetched', fetches.length === 1 && /solo\/mitya\.json$/.test(fetches[0]), fetches.join(','));

  const pickBtn = d.getElementById('pickCharBtn');
  if (pickBtn) { pickBtn.click(); await sleep(400); }
  const chips = [...d.querySelectorAll('#pgrid [data-pick]')];
  check('picker lists every character', chips.length === 123, chips.length);
  const albedo = chips.find(c => c.dataset.pick === 'Albedo');
  if (albedo) { albedo.click(); await sleep(1500); }
  check('switching character loads its playbook', fetches.length === 2 && /albedo\.json$/.test(fetches[1]), fetches.join(','));
  check('switched character has goals', d.querySelectorAll('.sgoals li').length > 0);

  const before = fetches.length;
  const pick2 = d.getElementById('pickCharBtn');
  if (pick2) { pick2.click(); await sleep(300); }
  const chip2 = [...d.querySelectorAll('#pgrid [data-pick]')].find(c => c.dataset.pick === 'Albedo');
  if (chip2) { chip2.click(); await sleep(900); }
  check('returning to a loaded character does not refetch', fetches.length === before, fetches.length - before + ' extra');


  console.log('\nfarm.html');
  const farmTrack = {
    Mitya: { lvl: 70, asc: false, tal: [6, 8, 6], have: {} },
    Furina: { lvl: 50, asc: true, tal: [4, 6, 8], have: {} }
  };
  d = await open('farm.html', '', w => w.localStorage.setItem('irminsul:tracker', JSON.stringify(farmTrack)));
  await sleep(900);
  const farmStats = [...d.querySelectorAll('.stat')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  check('plan renders resin + day estimate', farmStats.length === 3 && /resin/.test(farmStats[0]), farmStats.join('|'));
  check('shopping list populated', d.querySelectorAll('#plan .frow').length > 4, d.querySelectorAll('#plan .frow').length);
  check('per-character rows link to guides', [...d.querySelectorAll('#plan .frow a')].some(a => /\.html$/.test(a.getAttribute('href') || '')));
  check('calendar shows 7 days', d.querySelectorAll('#cal .day').length === 7, d.querySelectorAll('#cal .day').length);
  check('today is marked', !!d.querySelector('#cal .day.today'));
  const mq = d.getElementById('mq');
  mq.value = 'Charity';
  mq.dispatchEvent(new d.defaultView.Event('input'));
  check('material lookup finds a talent series', /Charity/.test(d.getElementById('mres').textContent));
  mq.value = 'zzz-no-such-material';
  mq.dispatchEvent(new d.defaultView.Event('input'));
  check('material lookup handles no results', /Nothing matches/.test(d.getElementById('mres').textContent));

  console.log('\nfarm.html vs builder.html');
  check('farm and builder disagree about nothing', await crossCheck());

  console.log('');
  if (failures) { console.error('app-test: ' + failures + ' check(s) failed'); process.exit(1); }
  console.log('app-test: all checks passed');


  // New feature regression checks
  console.log('\nnew features');
  {
    const soloDoc = await open('solo.html', '?c=mitya');
    const crIn = soloDoc.querySelector('.sstat-in[data-stat="cr"]');
    check('solo.html has current-stat input', !!crIn);

    const rvCr = soloDoc.getElementById('rvCr');
    const rvCd = soloDoc.getElementById('rvCd');
    check('solo.html has RV/CV inputs', !!(rvCr && rvCd));

  }
  {
    const farmDoc = await open('farm.html', '', w => {
      w.localStorage.setItem('irminsul:tracker', JSON.stringify({
        Mitya: { lvl: 70, asc: false, tal: [6, 8, 6], tgtLvl: 90, tgtTal: [9, 9, 9] }
      }));
    });
    const fragIn = farmDoc.getElementById('fragIn');
    const bagIn = farmDoc.querySelector('.bag-in');
    check('farm.html has fragile & bag inputs', !!(fragIn && bagIn));
  }

  console.log('\ncolour themes');
  const themePages = [
    ['index.html', ''],
    ['teams.html', ''],
    ['weapons.html', ''],
    ['mitya.html', ''],
    ['farm.html', ''],
    ['builder.html', '?t=mitya,valeriy'],
    ['builder.html', '?t=mitya,valeriy&track=1'],
    ['solo.html', '?c=mitya'],
    ['404.html', '']
  ];
  for (const [file, q] of themePages) {
    const lightDoc = await open(file, q, null, { dark: false });
    const lightBad = contrastProblems(lightDoc.body);
    check('light mode readable: ' + file + (q ? ' ' + q : ''), lightBad.length === 0, lightBad.slice(0, 3).join(' ; '));
  }
  // Dark mode is NOT re-checked here on purpose: jsdom applies the light :root
  // regardless of prefers-color-scheme, so a dark run would compare dark-theme
  // accents against light-theme CSS and produce bogus results. Dark-theme token
  // parity is asserted statically in tools/site-check.js instead.

})().catch(e => { console.error('app-test: crashed -> ' + e.message); process.exit(1); });
