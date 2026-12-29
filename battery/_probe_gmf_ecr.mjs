// _probe_gmf_ecr.mjs — GMF v0.9.16: THE FORGE ARITHMETIC (Astra's ECR-1/2/3
// from the encounter/CR study — her priority trio — + ECR-5/6 and the
// IRO-19/20 pending-draft refinements; Adam's ratified rule: the T/ACtical
// adjustment recomputes from the FINAL Natural AC).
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

// ---- E1 (ECR-1): advanced opponents carry raw AND combat HP — priced at FINAL Natural AC ----
const r1 = await page.evaluate(() => {
  const out = {};
  const wi = BESTIARY.findIndex(f => /^WOLF$/i.test(f.parent));
  const w3 = advanceCreature(BESTIARY[wi].parent, 0, 3);
  out.sameSize = w3.hp === 19 && w3.natAC === 2 && w3.combatHP === 29;          // her 19 raw / 29 combat
  const w4 = advanceCreature(BESTIARY[wi].parent, 0, 4);
  out.large = w4.hp === 34 && w4.natAC === 4 && w4.combatHP === 54 && w4.hardness === 4;   // her 34/+4/54/H4
  const ab = BESTIARY.find(f => /^ABOLETH$/i.test(f.parent));
  const a12 = advanceCreature(ab.parent, 0, 12);
  out.abolethRaw = a12.hp === 114;                                               // her preserved control
  // fielding: the advanced seat enters at COMBAT HP
  localStorage.clear(); OPS = opsBlank(); ROSTER = []; TRAY = [];
  localStorage.setItem('gmf_encounters', JSON.stringify([{ id: 'e-t', name: 'T', tray: [{ fam: BESTIARY[wi].parent, vi: -1, n: 1, label: w4.label, d: w4 }] }]));
  show('ops'); renderOps();
  document.getElementById('o-enc').innerHTML = '<option value="0">T</option>';
  document.getElementById('o-enc').value = '0'; opsSeed();
  out.fielded = OPS.combat[0].hp === 54 && OPS.combat[0].maxhp === 54;           // her 290 reversals are dead
  // a LEGACY saved statblock (no combatHP) falls back to raw + the base printed adjustment
  const legacy = JSON.parse(JSON.stringify(w4)); delete legacy.combatHP; delete legacy.natAC;
  OPS = opsBlank();
  localStorage.setItem('gmf_encounters', JSON.stringify([{ id: 'e-l', name: 'L', tray: [{ fam: BESTIARY[wi].parent, vi: 0, n: 1, label: legacy.label, d: legacy }] }]));
  renderOps(); document.getElementById('o-enc').innerHTML = '<option value="0">L</option>';
  document.getElementById('o-enc').value = '0'; opsSeed();
  out.legacy = OPS.combat[0].hp === 34 + 10;                                     // raw + the BASE +10 (her arithmetic control)
  return out;
});
ck('E1. ECR-1: raw and combat HP separate, the T/AC adjustment derived from FINAL Natural AC, advanced seats field at combat strength',
  r1.sameSize && r1.large && r1.abolethRaw && r1.fielded && r1.legacy, JSON.stringify(r1));

// ---- E2 (ECR-2): the inherited MD term prices ONCE ----
const r2 = await page.evaluate(() => {
  const out = {};
  const an = BESTIARY.find(f => /^ANGEL$/i.test(f.parent));
  const p15 = advanceCreature(an.parent, 1, 15);                                  // her Planetar 14→15
  out.decomposed = /abilities 1\.7 \(non-MD\)/.test(p15.crNote) && /\+ MD 1 /.test(p15.crNote);
  const ab = BESTIARY.find(f => /^ABOLETH$/i.test(f.parent));
  const a24 = advanceCreature(ab.parent, 0, 24);                                  // her Aboleth: no inherited MD, a new +2 survives
  out.newSurvives = /abilities 0 \(non-MD\)/.test(a24.crNote) && /\+ MD 2 /.test(a24.crNote);
  return out;
});
ck('E2. ECR-2: the ability subtotal sheds its inherited MD by name; the recalculated routine prices the surcharge once',
  r2.decomposed && r2.newSurvives, JSON.stringify(r2));

// ---- E3 (ECR-3): modifier differences, never raw points ----
const r3 = await page.evaluate(() => {
  const out = {};
  const wi = BESTIARY.find(f => /^WOLF$/i.test(f.parent));
  const w4 = advanceCreature(wi.parent, 0, 4);                                    // STR 13→22: +5 modifier, not +9 points
  out.grapple = w4.grapple === 13;                                                // her +13 (was +17)
  out.bite = /\+9\s+melee/i.test(w4.fullAttack);                                  // her odd-to-even check (was +8)
  out.dmg = /\+5 damage/.test(w4.dmgNote);
  const w3 = advanceCreature(wi.parent, 0, 3);                                    // no size change: STR 13→13 — only BAB moves
  out.noChange = /\+4\s+melee/i.test(w3.fullAttack) && w3.grapple === 3;          // +dBAB 1, no phantom STR credit
  return out;
});
ck('E3. ECR-3: grapple and attack move by the difference of modifiers (Wolf 4 HD: grapple +13, bite +9)',
  r3.grapple && r3.bite && r3.dmg && r3.noChange, JSON.stringify(r3));

// ---- E5 (ECR-5): the Encounter Level dies with the opposition ----
const r5 = await page.evaluate(() => {
  const out = {};
  localStorage.clear(); ROSTER = [{ name: 'A', ecl: 3, cgid: null, pid: 'p1' }]; TRAY = [];
  show('forge');
  const og = BESTIARY.findIndex(f => /^OGRE$/i.test(f.parent));
  TRAY = [{ fam: BESTIARY[og].parent, vi: 0, n: 1, cr: 3 }]; renderF();
  const meter = document.getElementById('f-meter');
  out.live = meter.dataset.el != null && +meter.dataset.el > 0;
  TRAY = []; renderF();
  out.cleared = meter.dataset.el == null;                                         // her stale EL 3 is dead
  forgeTreasure();
  out.refused = /Field an encounter first/.test(document.getElementById('f-loot').textContent);
  // all-scenery: a CR 11 party stares down one lone Ogre
  ROSTER = [11, 11, 11, 11].map((e, i) => ({ name: 'H' + i, ecl: e, cgid: null, pid: 'ph' + i }));
  TRAY = [{ fam: BESTIARY[og].parent, vi: 0, n: 1, cr: 3 }]; renderF();
  out.scenery = meter.dataset.el == null && /All scenery/.test(meter.textContent);
  forgeTreasure();
  out.sceneryRefused = /All scenery/.test(document.getElementById('f-loot').textContent);
  return out;
});
ck('E5. ECR-5: an emptied or all-scenery tray invalidates the EL and the payout — no leftover treasure level',
  r5.live && r5.cleared && r5.refused && r5.scenery && r5.sceneryRefused, JSON.stringify(r5));

// ---- E6 (ECR-6): the fractions live ----
const r6 = await page.evaluate(() => {
  const out = {};
  const hob = BESTIARY.find(f => /^HOBGOBLIN$/i.test(f.parent));
  const kob = BESTIARY.find(f => /^KOBOLD$/i.test(f.parent));
  const zap = BESTIARY.find(f => /^ZAP$/i.test(f.parent));
  const psi = BESTIARY.find(f => /^PSICRYSTAL$/i.test(f.parent));
  out.hob = hob && hob.variants.some(v => v.cr === 0.5);
  out.kob = kob && kob.variants.some(v => v.cr === 0.25) && kob.variants.some(v => v.cr === 5);   // the base AND the leader
  out.zap = zap && zap.variants.some(v => v.cr === 0.25);
  out.psi = psi && psi.variants.every(v => v.cr == null);                         // 'Included with master' stays unpriced
  // the picker finds the base Kobold now
  show('forge'); document.getElementById('f-q').value = 'kobold'; renderFPick();
  out.picker = (document.getElementById('f-pick').textContent.match(/CR/g) || []).length >= 2;
  return out;
});
ck('E6. ECR-6: Hobgoblin ½, Kobold ¼ and Zap ¼ price and appear in the picker; the Psicrystal stays unpriced',
  r6.hob && r6.kob && r6.zap && r6.psi && r6.picker, JSON.stringify(r6));

// ---- E7 (IRO-19): the generated name freezes in the pending draft ----
const r7 = await page.evaluate(() => {
  const out = {};
  localStorage.clear(); TRAY = [{ fam: 'wolf', vi: 0, n: 2 }]; show('forge'); renderF();
  const _get = localStorage.getItem.bind(localStorage);
  const _set = localStorage.setItem.bind(localStorage);
  let arm = false;
  localStorage.setItem = (k, v) => { const r = _set(k, v); if (k === 'gmf_encounters') arm = true; return r; };
  localStorage.getItem = (k) => { if (arm && k === 'gmf_encounters') { arm = false; throw new Error('verify fail'); } return _get(k); };
  document.getElementById('f-encname').value = '';                                // unnamed: the default generates ONCE
  forgeSave();
  localStorage.getItem = _get; localStorage.setItem = _set;
  out.kept = JSON.parse(localStorage.getItem('gmf_encounters')).length === 1;
  document.getElementById('f-encname').value = '';                                // her lost-field case: the retry is still blank
  forgeSave();
  const lib = JSON.parse(localStorage.getItem('gmf_encounters'));
  out.once = lib.length === 1 && lib[0].name === 'Encounter 1';                   // her Encounter 1 + Encounter 2 is dead
  out.clean = localStorage.getItem('gmf_enc_pending') == null;
  return out;
});
ck('E7. IRO-19: an unnamed save\'s generated name freezes with the draft — the blank-field retry resumes, never renames',
  r7.kept && r7.once && r7.clean, JSON.stringify(r7));

// ---- E8 (IRO-20): the pending draft is durable; conflicts suspend ----
const r8 = await page.evaluate(() => {
  const out = {};
  localStorage.clear(); TRAY = [{ fam: 'wolf', vi: 0, n: 4 }]; show('forge'); renderF();
  // the marker write refused → the save REFUSES (her two Fours are dead)
  const _set = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { if (k === 'gmf_enc_pending') throw new Error('denied'); return _set(k, v); };
  document.getElementById('f-encname').value = 'Four';
  forgeSave();
  localStorage.setItem = _set;
  out.refused = (localStorage.getItem('gmf_encounters') == null
    || JSON.parse(localStorage.getItem('gmf_encounters')).length === 0)
    && document.getElementById('f-encname').value === 'Four';
  // a same-id conflict suspends: both versions preserved, nothing overwritten
  localStorage.setItem('gmf_encounters', JSON.stringify([{ id: 'e-x', name: 'Four', tray: [{ fam: 'bear', vi: 0, n: 1 }], saved: 'x' }]));
  localStorage.setItem('gmf_enc_pending', JSON.stringify({ id: 'e-x', name: 'Four', tray: JSON.stringify(TRAY) }));
  forgeSave();
  const lib = JSON.parse(localStorage.getItem('gmf_encounters'));
  out.suspended = lib.length === 1 && lib[0].tray[0].fam === 'bear'
    && localStorage.getItem('gmf_enc_pending') != null
    && /DIFFERENT contents/.test(document.querySelector('.importnote')?.textContent || '');
  // duplicate ids likewise (the retry resumes the pending name)
  localStorage.setItem('gmf_encounters', JSON.stringify([{ id: 'e-y', name: 'A', tray: [] }, { id: 'e-y', name: 'B', tray: [] }]));
  localStorage.setItem('gmf_enc_pending', JSON.stringify({ id: 'e-y', name: 'A', tray: JSON.stringify(TRAY) }));
  document.getElementById('f-encname').value = 'A';
  forgeSave();
  out.dupSuspended = JSON.parse(localStorage.getItem('gmf_encounters')).length === 2;
  // an unreadable marker is not a missing one
  localStorage.setItem('gmf_enc_pending', '{bad');
  localStorage.setItem('gmf_encounters', JSON.stringify([]));
  document.getElementById('f-encname').value = 'Four';
  forgeSave();
  out.badMarker = JSON.parse(localStorage.getItem('gmf_encounters')).length === 0
    && document.getElementById('f-encname').value === 'Four';
  return out;
});
ck('E8. IRO-20: the pending draft must be durable before the append; conflicts and unreadable markers suspend, preserve, and say so',
  r8.refused && r8.suspended && r8.dupSuspended && r8.badMarker, JSON.stringify(r8));

await browser.close();
const realErrors = errors.filter(e => !/favicon|net::ERR/i.test(e));
console.log(`== GMF ECR: ${pass}/${pass + fail} == · ${realErrors.length} page errors`);
if (realErrors.length) console.log(realErrors.slice(0, 5).join('\n'));
process.exit(fail === 0 && realErrors.length === 0 ? 0 : 1);
