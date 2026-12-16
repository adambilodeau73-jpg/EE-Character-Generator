// _probe_gmf_triage.mjs — GMF v0.9.7: Adam's triage-table rulings (2026-12-16)
// on Astra's remaining findings: party-modifier persistence (row 1), stale
// seed messaging + producer/schema split (row 5), authoritative ECL (row 6),
// the Loom player-safe copy (row 4), the CR basis label (row 7).
import puppeteer from 'puppeteer';
import { existsSync } from 'node:fs';
const GMF_FILE = process.env.GMF_FILE || ['C:/Users/adam_/repos/EE-GM-Familiar/gmf.html', 'C:/Users/adam_/EE/EE-GM-Familiar/gmf.html'].find(p => existsSync(p));
const GMF_URL = 'file:///' + GMF_FILE;

const browser = await puppeteer.launch({ headless: 'new' });
const page = await browser.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.goto(GMF_URL, { waitUntil: 'load', timeout: 60000 });

let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

// ---- Row 1: party modifiers persist across a reload (Astra's criterion:
// four ECL-5 PCs with generation +1 and tuning +1 remain CR 7 after reload).
const r1 = await page.evaluate(() => {
  localStorage.clear(); ROSTER = []; TRAY = [];
  show('forge');
  for (let i = 0; i < 4; i++) { document.getElementById('f-pcname').value = 'P' + i; document.getElementById('f-pclvl').value = 5; forgeAddPC(); }
  document.getElementById('f-attrgen').checked = true;
  document.getElementById('f-tune').value = '1';
  pmodsSave(); renderF();
  return { crBefore: partyCR() };
});
await page.reload({ waitUntil: 'load' });
const r1b = await page.evaluate(() => {
  show('forge');
  return { gen: document.getElementById('f-attrgen').checked, tune: document.getElementById('f-tune').value, crAfter: partyCR(), meter: (document.getElementById('f-meter') || {}).innerHTML || '' };
});
ck('1. row 1: modifiers persist — CR 7 before and after reload', r1.crBefore === 7 && r1b.gen === true && r1b.tune === '1' && r1b.crAfter === 7, `before ${r1.crBefore}, after ${r1b.crAfter} (gen=${r1b.gen}, tune=${r1b.tune})`);

const r2 = await page.evaluate(async () => {
  const out = {};
  // ---- Row 5: the seed carries producer + schema stamps; messaging is current.
  const seeds = [];
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if ((this.href || '').startsWith('data:application/json')) { seeds.push(JSON.parse(decodeURIComponent(this.href.split(',')[1]))); return; }
    return origClick.apply(this, arguments);
  };
  show('bestiary'); document.getElementById('b-q').value = ''; renderB();
  const idx = VIEW.findIndex(f => f.variants.length >= 1);
  advPanel(idx); advSeed(idx, 0);
  HTMLAnchorElement.prototype.click = origClick;
  out.seedFrom = seeds[0] && seeds[0].from;
  out.seedSchema = seeds[0] && seeds[0].schema;
  out.seedMarker = seeds[0] && seeds[0].seed;   // the CG's key — must stay 'ee-creature'
  out.staleGone = !document.body.innerHTML.includes('arrives in a coming CG version') && !document.body.innerHTML.includes('ARRIVING in a coming CG version');

  // ---- Row 6: an explicit final ECL is authoritative (rlm NOT re-added);
  // a derived figure still adds rlm.
  ROSTER = []; saveForge();
  const mkFile = (payload) => ({ files: [new File([JSON.stringify(payload)], 'p.json', { type: 'application/json' })], value: '' });
  const tick = () => new Promise(res => setTimeout(res, 120));
  show('forge');
  document.getElementById('f-attrgen').checked = false; document.getElementById('f-tune').value = '0'; pmodsSave();
  forgeImport(mkFile([{ id: 'e1', name: 'Explicit', ecl: 5, rlm: 2 }])); await tick();
  forgeImport(mkFile([{ id: 'd1', name: 'Derived', classes: [{ name: 'Fighter', level: 3 }], rlm: 2 }])); await tick();
  out.explicitEcl = (ROSTER.find(p => p.name === 'Explicit') || {}).ecl;   // 5, not 7
  out.derivedEcl = (ROSTER.find(p => p.name === 'Derived') || {}).ecl;     // 3 + 2 = 5

  // ---- Row 4: the Loom player copy excludes everything beneath the weave.
  show('loom');
  let herring = null, straight = null;
  for (let i = 0; i < 400 && !(herring && straight); i++) {
    loFate();
    const k = LO.fate && LO.fate.kind;
    if (k === 'herring' && !herring) herring = { gm: loText(), pc: loTextPlayer() };
    if (k === 'straight' && !straight) straight = { gm: loText(), pc: loTextPlayer() };
  }
  out.gotBoth = !!(herring && straight);
  if (herring) {
    out.gmHasTruth = herring.gm.includes('GM ONLY') && herring.gm.includes('GM DOSSIER');
    out.pcClean = !/GM ONLY|GM DOSSIER|RED HERRING|Fate's d20|Twist \(|Subplot:|BENEATH/.test(herring.pc);
    out.pcHasPremise = herring.pc.length > 80 && herring.pc.includes('player handout');
  }
  if (straight) out.pcCleanStraight = !/Fate's d20|Twist \(|Subplot:|GM/.test(straight.pc);

  // ---- Row 7: the Forge meter names its calculus.
  show('forge');
  const fOgre = BESTIARY.findIndex(f => f.parent === 'OGRE');
  forgeAdd(fOgre, 0);
  out.basisLabel = (document.getElementById('f-meter').innerHTML || '').includes('E&amp;E calculus');  // innerHTML entity-escapes the ampersand
  localStorage.clear();
  return out;
});

ck('2. row 5: producer stamp is the live build + schema marker split', /^GMF v\d+\.\d+\.\d+$/.test(r2.seedFrom || '') && r2.seedSchema === 'ee-creature/1.0' && r2.seedMarker === 'ee-creature', `from "${r2.seedFrom}", schema "${r2.seedSchema}"`);
ck('3. row 5: the forthcoming-import message is gone', r2.staleGone === true);
ck('4. row 6: explicit ECL 5 + rlm 2 imports as 5 (authoritative)', r2.explicitEcl === 5, `got ${r2.explicitEcl}`);
ck('5. row 6: derived 3 + rlm 2 imports as 5 (modifier applies when deriving)', r2.derivedEcl === 5, `got ${r2.derivedEcl}`);
ck('6. row 4: found herring + straight weaves to test', r2.gotBoth === true);
ck('7. row 4: the GM dossier is labeled and carries the truth', r2.gmHasTruth === true);
ck('8. row 4: the player copy excludes the d20, twists, subplots and the beneath', r2.pcClean === true && r2.pcHasPremise === true && r2.pcCleanStraight === true);
ck('9. row 7: the Forge meter names the E&E calculus basis', r2.basisLabel === true);
ck('10. zero console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
