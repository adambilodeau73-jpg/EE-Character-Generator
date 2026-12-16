// _probe_gmf_interop.mjs — GMF v0.9.6: Astra's H2 + H3 (communiqué 2026-12-16).
// H2: the exported seed always matches the VISIBLE variant (stale-panel fix).
// H3: identity-aware party import — reimports update, never duplicate.
import puppeteer from 'puppeteer';
import { existsSync } from 'node:fs';
const GMF_URL = 'file:///' + (process.env.GMF_FILE || ['C:/Users/adam_/repos/EE-GM-Familiar/gmf.html', 'C:/Users/adam_/EE/EE-GM-Familiar/gmf.html'].find(p => existsSync(p)));

const browser = await puppeteer.launch({ headless: 'new' });
const page = await browser.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.goto(GMF_URL, { waitUntil: 'load', timeout: 60000 });

let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

const r = await page.evaluate(async () => {
  const out = {};
  localStorage.clear(); ROSTER = []; TRAY = [];

  // ---- H2: the stale Advancer export ----
  // House probe doctrine: stub the anchor click (like window.print/mailto).
  const seeds = [];
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if ((this.href || '').startsWith('data:application/json')) { seeds.push(JSON.parse(decodeURIComponent(this.href.split(',')[1]))); return; }
    return origClick.apply(this, arguments);
  };
  show('bestiary');
  document.getElementById('b-q').value = ''; renderB();
  const idx = VIEW.findIndex(f => f.variants.length >= 2);
  const fam = VIEW[idx];
  out.famName = fam.parent; out.v0 = fam.variants[0].label; out.v1 = fam.variants[1].label;
  advPanel(idx);                                   // open the Advancer on variant 0
  const vsel = document.querySelector(`[id="vsel-${idx}"]`);
  out.hasVsel = !!vsel;
  if (vsel) { vsel.value = '1'; pickV(vsel, idx); }  // switch the VISIBLE variant, panel open
  advSeed(idx, 0);                                 // handler still carries the STALE baked vi=0
  out.seed1 = seeds[0] && seeds[0].label;          // must be the visible variant 1
  out.advlastCleared = !Object.keys(ADVLAST).length;
  // switch back and export again — first download after each switch matches the label
  if (vsel) { vsel.value = '0'; pickV(vsel, idx); }
  advSeed(idx, 1);                                 // stale baked vi=1 this time
  out.seed2 = seeds[1] && seeds[1].label;
  // H2c: re-filtering closes the panel and drops derivations
  ADVLAST[0] = { fam: 'ghost' }; ADV.open = idx;
  renderB();
  out.h2c = ADV.open === null && !Object.keys(ADVLAST).length;
  HTMLAnchorElement.prototype.click = origClick;

  // ---- H3: identity-aware import ----
  show('forge');
  const mkFile = (payload) => ({ files: [new File([JSON.stringify(payload)], 'party.json', { type: 'application/json' })], value: '' });
  const party = ['Amber', 'Blue', 'Coral', 'Dawn'].map((n, i) => ({ id: 'cg-' + i, name: n, classes: [{ name: 'Fighter', level: 5 }] }));
  const tick = () => new Promise(res => setTimeout(res, 120));
  document.getElementById('f-attrgen').checked = false; document.getElementById('f-tune').value = '0';
  forgeImport(mkFile(party)); await tick();
  out.n1 = ROSTER.length; out.cr1 = partyCR();
  forgeImport(mkFile(party)); await tick();        // the identical roster again
  out.n2 = ROSTER.length; out.cr2 = partyCR();     // H3a: still 4, still CR 5
  // Table Ops: Add Party twice → four seats, once each
  show('ops');
  opsParty(); opsParty();
  out.opsPCs = OPS.combat.filter(c => c.src === 'pc').length;
  // H3b: one hero renamed and raised — combat state survives, CR moves to 6
  const amberRow = OPS.combat.find(c => c.src === 'pc' && c.name === 'Amber');
  if (amberRow) { amberRow.init = 17; amberRow.hp = 30; amberRow.maxhp = 30; }
  forgeImport(mkFile([{ id: 'cg-0', name: 'Amber the Bold', classes: [{ name: 'Fighter', level: 9 }] }])); await tick();
  show('forge');
  out.n3 = ROSTER.length; out.cr3 = partyCR();     // avg (9+5+5+5)/4 = 6 → CR 6
  const renamed = OPS.combat.find(c => c.src === 'pc' && c.name === 'Amber the Bold');
  out.h3bState = renamed && renamed.init === 17 && renamed.hp === 30;
  out.opsPCs3 = OPS.combat.filter(c => c.src === 'pc').length;
  // H3c: two id-less heroes sharing a name stay independently seated
  document.getElementById('f-pcname').value = 'Twin'; document.getElementById('f-pclvl').value = 5; forgeAddPC();
  document.getElementById('f-pcname').value = 'Twin'; document.getElementById('f-pclvl').value = 5; forgeAddPC();
  show('ops'); opsParty();
  out.twinSeats = OPS.combat.filter(c => c.src === 'pc' && c.name === 'Twin').length;
  // H3d-lite: an empty object cannot silently create PC 1
  const before = ROSTER.length;
  forgeImport(mkFile([{}])); await tick();
  out.h3dEmpty = ROSTER.length === before;
  localStorage.clear();
  return out;
});

ck('1. H2a: export after a variant switch carries the VISIBLE label', r.hasVsel && r.seed1 === r.v1, `${r.famName}: got "${r.seed1}", visible "${r.v1}"`);
ck('2. H2a: and again after switching back', r.seed2 === r.v0, `got "${r.seed2}", visible "${r.v0}"`);
ck('3. H2: the stale derivation is dropped on switch', r.advlastCleared === true);
ck('4. H2c: re-filtering closes the panel and clears the cache', r.h2c === true);
ck('5. H3a: the identical roster imported twice stays four at CR 5', r.n1 === 4 && r.n2 === 4 && r.cr2 === 5, `n ${r.n1}→${r.n2}, CR ${r.cr1}→${r.cr2}`);
ck('6. H3a: Add Party twice seats four PCs once each', r.opsPCs === 4, `${r.opsPCs} seats`);
ck('7. H3b: rename+raise updates in place — CR 6, combat state survives', r.n3 === 4 && r.cr3 === 6 && r.h3bState === true && r.opsPCs3 === 4, `n ${r.n3}, CR ${r.cr3}, init/hp kept=${r.h3bState}`);
ck('8. H3c: two same-name heroes hold independent seats', r.twinSeats === 2, `${r.twinSeats} Twin seats`);
ck('9. H3d: an empty object imports nothing', r.h3dEmpty === true);
ck('10. zero console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
