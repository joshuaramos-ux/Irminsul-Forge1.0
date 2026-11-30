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

  console.log('');
  if (failures) { console.error('app-test: ' + failures + ' check(s) failed'); process.exit(1); }
  console.log('app-test: all checks passed');
})().catch(e => { console.error('app-test: crashed -> ' + e.message); process.exit(1); });
