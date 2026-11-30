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

async function open(file, query, setup) {
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, file), 'utf8'), {
    url: 'https://x.test/' + file + (query || ''),
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse: w => { stubFetch(w); if (setup) setup(w); }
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
})().catch(e => { console.error('app-test: crashed -> ' + e.message); process.exit(1); });
