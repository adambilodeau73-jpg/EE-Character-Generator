// _probe_gmf_continuity.mjs — GMF v0.9.12: CAMPAIGN CONTINUITY (batch D of the
// consolidated docket: Astra's CC-1/2/3/4/5/6 + COM-9/10 from the 12-20 study
// log, under the 12-28 sitting's rulings — the CG export governs first-import
// HP; the print's disabled/dying/dead model; clamp + labeled GM override;
// modifier-then-die initiative ties).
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

const HELPERS = `(() => ({
  mkFile:(payload)=>({files:[new File([JSON.stringify(payload)],'p.json',{type:'application/json'})],value:''}),
  tick:()=>new Promise(res=>setTimeout(res,120)),
  evs:(k)=>OPS.events.filter(e=>e.kind===k),
  hero:(n,o)=>Object.assign({id:'cg-'+n,name:n,classes:[{name:'Fighter',level:5}],attrs:[10,14,13,10,10,10],currentHP:25,maxHP:25},o||{}),
  reset:()=>{localStorage.clear();ROSTER=[];TRAY=[];OPS=opsBlank();window.__confirms=[];window.__prompts=[];},
  amt:(i,v)=>{document.getElementById('o-amt-'+i).value=String(v);},
}))()`;

await page.evaluate(() => {
  window.__confirms = []; window.__prompts = [];
  window.confirm = () => (window.__confirms.length ? window.__confirms.shift() : true);
  window.prompt = () => (window.__prompts.length ? window.__prompts.shift() : null);
});

// ---- CT1 (CC-3, Critical): the archive write is VERIFIED — a quota failure keeps the session ----
const r1 = await page.evaluate(async (H) => {
  const { mkFile, tick, evs, reset } = eval(H); const out = {};
  reset(); show('ops');
  OPS.events.push({ seq: ++OPS.seq, t: '', kind: 'note', note: 'the session that must not die' }); opsSave();
  const sid = OPS.id;
  const _set = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { if (k === 'gmf_sessions') throw new Error('quota'); return _set(k, v); };
  window.__confirms = [false];                                 // decline the export offer
  opsNew();
  out.kept = OPS.id === sid && OPS.events.length === 1;        // the session survived
  out.noBlankArchive = !localStorage.getItem('gmf_sessions');
  localStorage.setItem = _set;                                 // space cleared
  opsNew();                                                    // the retry
  const arc = JSON.parse(localStorage.getItem('gmf_sessions') || '[]');
  out.archivedOnce = arc.filter(s => s.id === sid).length === 1;
  out.fresh = OPS.id !== sid && OPS.events.length === 0;
  return out;
}, HELPERS);
ck('CT1. CC-3: a failed archive KEEPS the session; the retry lands it exactly once',
  r1.kept && r1.noBlankArchive && r1.archivedOnce && r1.fresh, JSON.stringify(r1));

// ---- CT2 (CC-1, Critical): the sheet's HP seats the hero; unknown asks, never assumes 0 ----
const r2 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, reset, amt } = eval(H); const out = {};
  reset(); show('forge');
  forgeImport(mkFile([hero('Rogue25')])); await tick();
  show('ops'); opsParty(); renderOps();
  const c = OPS.combat.find(x => x.name === 'Rogue25');
  out.seeded = c && c.hp === 25 && c.maxhp === 25 && c.con === 13;
  amt(OPS.combat.indexOf(c), 1); opsHP(OPS.combat.indexOf(c), -1);
  out.expect24 = c.hp === 24;                                  // her test: 24 from 25, never −1 from nothing
  // the hand-added seat: unknown ≠ zero — the first touch asks for a baseline
  document.getElementById('o-adhoc').value = 'Stranger'; document.getElementById('o-adhp').value = ''; opsAdhoc(); renderOps();
  const s = OPS.combat.find(x => x.name === 'Stranger');
  const si = OPS.combat.indexOf(s);
  window.__prompts = [null]; amt(si, 3); opsHP(si, -1);
  out.declinedStaysUnknown = s.hp == null;
  window.__prompts = ['12']; amt(si, 3); opsHP(si, -1);
  out.baselined = s.hp === 9;                                  // 12 − 3, not 0 − 3
  // reimport after a level-up PRESERVES battle damage, follows capacity
  show('forge'); forgeImport(mkFile([hero('Rogue25', { maxHP: 30, currentHP: 30, level: 6 })])); await tick();
  out.damageKept = c.hp === 24 && c.maxhp === 30;
  return out;
}, HELPERS);
ck('CT2. CC-1: the CG export governs the seat\'s HP; unknown asks for a baseline; reimport keeps battle damage',
  r2.seeded && r2.expect24 && r2.declinedStaysUnknown && r2.baselined && r2.damageKept, JSON.stringify(r2));

// ---- CT3 (CC-2, Critical): disabled 0 / dying −1 / dead −13 at CON 13 — death fires ONCE ----
const r3 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, evs, reset, amt } = eval(H); const out = {};
  reset(); show('forge');
  forgeImport(mkFile([hero('Wren')])); await tick();
  show('ops'); opsParty(); renderOps();
  const c = OPS.combat.find(x => x.name === 'Wren'); const i = OPS.combat.indexOf(c);
  amt(i, 25); opsHP(i, -1);                                    // 25 → 0
  out.disabled = opsStateOf(c) === 'disabled' && evs('death').length === 0;
  amt(i, 1); opsHP(i, -1);                                     // 0 → −1: dying at −[CON mod] = −1
  out.dying = opsStateOf(c) === 'dying' && evs('death').length === 0;
  amt(i, 1); opsHP(i, -1);                                     // −1 → −2: SAME state, no new event
  const stateEvs = evs('state').length;
  amt(i, 1); opsHP(i, -1);                                     // −2 → −3
  out.noRepeat = evs('state').length === stateEvs && evs('death').length === 0;
  amt(i, 10); opsHP(i, -1);                                    // −3 → −13 = −[CON score]: DEAD
  out.dead = opsStateOf(c) === 'dead' && evs('death').length === 1;
  amt(i, 1); opsHP(i, -1);                                     // further damage: never a second death
  out.deathOnce = evs('death').length === 1;
  // stabilization + the healing law (any healing stabilizes; to 0 = conscious disabled)
  renderOps();
  document.getElementById('o-adhoc').value = 'Faln'; document.getElementById('o-adhp').value = '20'; opsAdhoc();
  const f = OPS.combat.find(x => x.name === 'Faln'); f.con = 13; renderOps();
  const fi = OPS.combat.indexOf(f);
  amt(fi, 21); opsHP(fi, -1);                                  // 20 → −1: dying
  out.dying2 = opsStateOf(f) === 'dying';
  opsStab(fi);                                                 // the ⚕ control
  out.stabilized = opsStateOf(f) === 'stable';
  renderOps(); amt(fi, 1); opsHP(fi, -1);                      // fresh damage reopens the wound (−2)
  out.reopened = opsStateOf(f) === 'dying';
  renderOps(); amt(fi, 1); opsHP(fi, 1);                       // heal 1 while negative: stable
  out.healStabilizes = f.hp === -1 && opsStateOf(f) === 'stable';
  renderOps(); amt(fi, 1); opsHP(fi, 1);                       // to 0: conscious disabled (COM-12: stable is a below-zero concept)
  out.toZeroDisabled = f.hp === 0 && opsStateOf(f) === 'disabled';
  return out;
}, HELPERS);
ck('CT3. CC-2: the printed thresholds (0/−mod/−score), ONE death event, stabilize + any-healing-stabilizes',
  r3.disabled && r3.dying && r3.noRepeat && r3.dead && r3.deathOnce && r3.dying2 && r3.stabilized && r3.reopened && r3.healStabilizes && r3.toZeroDisabled, JSON.stringify(r3));

// ---- CT9 (CC-12, Critical): the retry lands the LATEST snapshot; malformed never means empty ----
const r9 = await page.evaluate(async (H) => {
  const { reset } = eval(H); const out = {};
  reset(); show('ops');
  OPS.events.push({ seq: ++OPS.seq, t: '', kind: 'note', note: 'first act' }); opsSave();
  const sid = OPS.id;
  // the write lands, the VERIFY read fails once (her transient fault)
  const _get = localStorage.getItem.bind(localStorage);
  let reads = 0;
  localStorage.getItem = (k) => { if (k === 'gmf_sessions') { reads++; if (reads === 2) throw new Error('read fail'); } return _get(k); };
  window.__confirms = [false];
  opsNew();
  localStorage.getItem = _get;
  out.kept = OPS.id === sid;
  OPS.events.push({ seq: ++OPS.seq, t: '', kind: 'note', note: 'the later note' }); opsSave();   // play continues
  opsNew();                                                      // the retry
  const arc = JSON.parse(localStorage.getItem('gmf_sessions') || '[]');
  const recs = arc.filter(s => s.id === sid);
  out.oneComplete = recs.length === 1 && recs[0].events.length === 2
    && recs[0].events.some(e => e.note === 'the later note');    // her vanished note
  // a malformed archive is never treated as empty
  localStorage.setItem('gmf_sessions', '{corrupted');
  OPS.events.push({ seq: ++OPS.seq, t: '', kind: 'note', note: 'x' }); opsSave();
  const sid2 = OPS.id;
  window.__confirms = [false];
  opsNew();
  out.untouched = OPS.id === sid2 && localStorage.getItem('gmf_sessions') === '{corrupted';
  localStorage.removeItem('gmf_sessions');
  return out;
}, HELPERS);
ck('CT9. CC-12: a verify failure keeps the session; the retry lands the COMPLETE record once; a malformed archive stays untouched',
  r9.kept && r9.oneComplete && r9.untouched, JSON.stringify(r9));

// ---- CT10 (CC-13 + COM-14): one reconciliation — changed stats and returning seats both refresh ----
const r10 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, reset } = eval(H); const out = {};
  reset(); show('forge');
  forgeImport(mkFile([hero('Wren', { attrs: [10, 12, 16, 10, 10, 10] })])); await tick();
  show('ops'); opsParty(); renderOps();
  const seat = OPS.combat.find(x => x.name === 'Wren');
  out.first = seat.con === 16 && seat.initmod === 1;
  // her repro: DEX 12→18, CON 16→18, everything else constant → was "unchanged"
  show('forge'); forgeImport(mkFile([hero('Wren', { attrs: [10, 18, 18, 10, 10, 10] })])); await tick();
  const note = document.querySelector('.importnote')?.textContent || '';
  out.updated = /1 updated/.test(note) && ROSTER.find(p => p.name === 'Wren').con === 18
    && seat.con === 18 && seat.initmod === 4;
  // the returning seat refreshes identity and capacity, keeps the table's state
  show('ops'); renderOps();
  const i = OPS.combat.indexOf(seat);
  document.getElementById('o-amt-' + i).value = '1'; opsHP(i, -1);   // battle damage: 24
  seat.cond.push('Shaken'); opsSave();
  show('forge'); forgeDropPC(ROSTER.findIndex(p => p.name === 'Wren'));
  forgeImport(mkFile([hero('Wren', { name: 'Wren the Red', currentHP: 35, maxHP: 35 })])); await tick();
  show('ops'); opsParty();
  const back = OPS.combat.filter(x => x.src === 'pc');
  out.returning = back.length === 1 && back[0] === seat
    && seat.name === 'Wren the Red' && seat.maxhp === 35 && seat.hp === 24
    && seat.cond.includes('Shaken');                                 // her stale name + 25 max are dead
  // the authoritative initiative total wins over DEX — an explicit 0 included
  show('forge');
  forgeImport(mkFile([hero('Quick', { attrs: [10, 14, 13, 10, 10, 10], initTotal: 6 })])); await tick();
  forgeImport(mkFile([hero('Slow', { attrs: [10, 18, 13, 10, 10, 10], initTotal: 0 })])); await tick();
  out.authoritative = ROSTER.find(p => p.name === 'Quick').initmod === 6
    && ROSTER.find(p => p.name === 'Slow').initmod === 0;
  return out;
}, HELPERS);
ck('CT10. CC-13/COM-14: changed stats never report unchanged; the returning seat refreshes; init.total governs (0 included)',
  r10.first && r10.updated && r10.returning && r10.authoritative, JSON.stringify(r10));

// ---- CT11 (COM-11): the clamp only ever ADDS — authorized excess survives a declined override ----
const r11 = await page.evaluate(async (H) => {
  const { evs, reset, amt } = eval(H); const out = {};
  reset(); show('ops'); renderOps();
  document.getElementById('o-adhoc').value = 'Seat'; document.getElementById('o-adhp').value = '25'; opsAdhoc(); renderOps();
  const c = OPS.combat[0];
  window.__confirms = [true]; amt(0, 5); opsHP(0, 1);              // the authorized override: 30/25
  out.overridden = c.hp === 30;
  window.__confirms = [false]; amt(0, 1); opsHP(0, 1);             // her repro: decline → fell to 25, "0 healed"
  const ev = evs('heal').pop();
  out.excessKept = c.hp === 30 && ev.data.clamped === true && ev.data.amount === 0;
  c.hp = 24; renderOps();
  window.__confirms = [false]; amt(0, 3); opsHP(0, 1);             // 24/25 + 3 declined → +1
  out.partial = c.hp === 25 && evs('heal').pop().data.amount === 1;
  window.__confirms = [true]; amt(0, 6); opsHP(0, 1);              // approved → 31
  out.approved = c.hp === 31 && evs('heal').pop().data.override === true;
  return out;
}, HELPERS);
ck('CT11. COM-11: a declined override applies max(0, room) — never healing downward; the labeled path stands',
  r11.overridden && r11.excessKept && r11.partial && r11.approved, JSON.stringify(r11));

// ---- CT12 (COM-12 + Adam's CON rulings): depletion, nonability, the death latch, explicit revival ----
const r12 = await page.evaluate(async (H) => {
  const { evs, reset, amt } = eval(H); const out = {};
  reset(); show('ops'); renderOps();
  document.getElementById('o-adhoc').value = 'Hero'; document.getElementById('o-adhp').value = '20'; opsAdhoc();
  const c = OPS.combat[0]; c.con = 16; renderOps();
  // her ladder at CON 16: 0 disabled · −1/−2 the grace band · −3 dying · −16 dead
  amt(0, 20); opsHP(0, -1); out.atZero = opsStateOf(c) === 'disabled';
  amt(0, 1); opsHP(0, -1); out.grace = opsStateOf(c) === 'disabled';
  amt(0, 2); opsHP(0, -1); out.dying = opsStateOf(c) === 'dying';
  renderOps(); amt(0, 2); opsHP(0, 1);                             // heal −3 → −1: the below-zero disabled GRACE band (the print)
  out.stableNeg = c.hp === -1 && opsStateOf(c) === 'disabled';
  renderOps(); amt(0, 1); opsHP(0, 1);                             // heal to exactly 0: conscious DISABLED, not stable
  out.zeroConscious = c.hp === 0 && opsStateOf(c) === 'disabled';
  amt(0, 16); opsHP(0, -1);                                        // 0 → −16 = −CON: dead, latched
  out.dead = opsStateOf(c) === 'dead' && evs('death').length === 1;
  renderOps(); amt(0, 1); opsHP(0, 1);                             // her revival-by-1-HP: −15 must STAY dead
  out.latched = c.hp === -15 && opsStateOf(c) === 'dead';
  renderOps(); amt(0, 1); opsHP(0, -1);                            // and the next hit is no second death
  out.noSecond = evs('death').length === 1;
  window.__confirms = [true]; opsRevive(0);                        // the explicit authorized return (HP adjusted separately)
  out.revived = !c.dead;
  renderOps(); amt(0, 17); opsHP(0, 1);                            // the GM gives HP back: −16 → 1
  out.backUp = c.hp === 1 && opsStateOf(c) === 'up';
  renderOps(); amt(0, 17); opsHP(0, -1);                           // a SUBSEQUENT death is a new event
  out.secondDeath = opsStateOf(c) === 'dead' && evs('death').length === 2;
  // depletion: an explicit CON 0 is dead at positive HP
  document.getElementById('o-adhoc').value = 'Husk'; document.getElementById('o-adhp').value = '10'; opsAdhoc(); renderOps();
  const h = OPS.combat[1]; window.__prompts = ['0']; opsConSet(1);
  out.depleted = h.con === 0 && h.conSrc === 'GM-set' && opsStateOf(h) === 'dead';
  // nonability: the construct stands at positive HP and is DESTROYED at 0
  document.getElementById('o-adhoc').value = 'Golem'; document.getElementById('o-adhp').value = '12'; opsAdhoc(); renderOps();
  const g = OPS.combat[2]; window.__prompts = ['-']; opsConSet(2); renderOps();
  out.constructUp = g.con === '—' && opsStateOf(g) === 'up';
  amt(2, 12); opsHP(2, -1);
  const dg = evs('death').pop();
  out.destroyed = opsStateOf(g) === 'destroyed' && dg.data && dg.data.how === 'destroyed';
  // the assumed 10 (Adam's neutral default): a blank hand-added seat dies at −10
  document.getElementById('o-adhoc').value = 'Blank'; document.getElementById('o-adhp').value = '5'; opsAdhoc(); renderOps();
  const bk = OPS.combat[3];
  amt(3, 6); opsHP(3, -1); out.assumedDying = opsStateOf(bk) === 'dying';   // −1 at mod 0
  amt(3, 9); opsHP(3, -1); out.assumedDead = opsStateOf(bk) === 'dead';     // −10 = −score
  return out;
}, HELPERS);
ck('CT12. COM-12: depletion/nonability/assumed-10 per the rulings; death latches; revival is explicit',
  r12.atZero && r12.grace && r12.dying && r12.stableNeg && r12.zeroConscious && r12.dead && r12.latched && r12.noSecond && r12.revived && r12.backUp && r12.secondDeath && r12.depleted && r12.constructUp && r12.destroyed && r12.assumedDying && r12.assumedDead, JSON.stringify(r12));

// ---- CT13 (COM-13 GMF + the falls alignment): integers only; the table shows what the Chronicler records ----
const r13 = await page.evaluate(async (H) => {
  const { evs, reset, amt } = eval(H); const out = {};
  reset(); show('ops');
  OPS.combat.push({ id: 'c' + (++OPS.seq), src: 'foe', fam: 'wolf', vi: 0, name: 'Wolf #1', init: null, hp: 13, maxhp: 13, cond: [] });
  renderOps();
  amt(0, '1.9'); opsHP(0, -1);
  out.fractionRefused = OPS.combat[0].hp === 13;                   // her floored 1 is dead
  amt(0, 13); opsHP(0, -1);                                       // to exactly 0
  const d = evs('death');
  out.fallsOnce = d.length === 1 && d[0].data && d[0].data.how === 'falls';
  out.aligned = opsStateOf(OPS.combat[0]) === 'down';              // the table matches the record
  renderOps(); amt(0, 2); opsHP(0, -1);
  out.noRepeat = evs('death').length === 1;
  return out;
}, HELPERS);
ck('CT13. COM-13/12: 1.9 refuses; a CON-unknown foe at 0 shows DOWN and falls exactly once',
  r13.fractionRefused && r13.fallsOnce && r13.aligned && r13.noRepeat, JSON.stringify(r13));

// ---- CT4 (CC-4): events carry the SEAT id — twins never blur ----
const r4 = await page.evaluate(async (H) => {
  const { reset, amt, evs } = eval(H); const out = {};
  reset(); show('ops'); renderOps();
  for (const n of ['Robin', 'Robin']) { document.getElementById('o-adhoc').value = n; document.getElementById('o-adhp').value = '10'; opsAdhoc(); }
  renderOps();
  amt(0, 3); opsHP(0, -1);
  amt(1, 5); opsHP(1, -1);
  const d = evs('damage');
  out.tids = d.length === 2 && d[0].tid === OPS.combat[0].id && d[1].tid === OPS.combat[1].id && d[0].tid !== d[1].tid;
  OPS.combat[0].init = 12; OPS.combat[1].init = 8; opsSort();
  const ini = evs('initiative').pop();
  out.initTids = Array.isArray(ini.data.tids) && ini.data.tids.length === 2 && ini.data.tids[0] !== ini.data.tids[1];
  return out;
}, HELPERS);
ck('CT4. CC-4: damage, conditions and the order carry seat ids — identical labels stay distinct',
  r4.tids && r4.initTids, JSON.stringify(r4));

// ---- CT5 (CC-5): the departed hero RESUMES the seat on reimport — no twin, no resurrection ----
const r5 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, evs, reset } = eval(H); const out = {};
  reset(); show('forge');
  forgeImport(mkFile([hero('Rowan'), hero('Oak'), hero('Fern'), hero('Moss')])); await tick();
  show('ops'); opsParty(); renderOps();
  const seat = OPS.combat.find(x => x.name === 'Rowan');
  seat.init = 16; seat.cond.push('Shaken'); opsSave();
  show('forge'); forgeDropPC(ROSTER.findIndex(p => p.name === 'Rowan'));   // the departure
  out.departed = evs('depart').length === 1 && opsParticipants().length === 3;
  forgeImport(mkFile([hero('Rowan')])); await tick();                      // the same CG id returns
  show('ops'); opsParty();
  const seats = OPS.combat.filter(x => x.src === 'pc');
  out.fourSeats = seats.length === 4;                                      // her bug: FIVE
  out.fourParts = opsParticipants().length === 4;
  const back = OPS.combat.find(x => x.name === 'Rowan');
  out.resumed = back === seat && back.init === 16 && back.cond.includes('Shaken');
  out.rejoined = evs('join').length === 1;
  // the unrelated namesake: a DIFFERENT CG id seats fresh
  show('forge'); forgeImport(mkFile([hero('Rowan', { id: 'cg-other-rowan' })])); await tick();
  show('ops'); opsParty();
  out.namesakeFresh = OPS.combat.filter(x => x.src === 'pc' && x.name === 'Rowan').length === 2;
  return out;
}, HELPERS);
ck('CT5. CC-5: a reimported CG id reconciles to its seat (init + conditions intact); a namesake stays distinct',
  r5.departed && r5.fourSeats && r5.fourParts && r5.resumed && r5.rejoined && r5.namesakeFresh, JSON.stringify(r5));

// ---- CT6 (CC-6): an older revision PREVIEWS — restore is deliberate ----
const r6 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, reset } = eval(H); const out = {};
  reset(); show('forge');
  forgeImport(mkFile([hero('Rowan', { level: 5 })])); await tick();
  const p = ROSTER.find(x => x.name === 'Rowan');
  out.atFive = p.ecl === 5;
  window.__confirms = [false];                                             // the GM declines the revert
  forgeImport(mkFile([hero('Rowan', { name: 'Robin', level: 4 })])); await tick();
  out.keptFive = p.ecl === 5 && p.name === 'Rowan';                        // her silent Rowan5→Robin4 is dead
  out.noteSaysKept = /kept \(older revision declined\)/.test(document.querySelector('.importnote')?.textContent || '');
  window.__confirms = [true];                                              // the deliberate restore (or a legal level loss)
  forgeImport(mkFile([hero('Rowan', { name: 'Robin', level: 4 })])); await tick();
  out.restored = p.ecl === 4 && p.name === 'Robin';
  return out;
}, HELPERS);
ck('CT6. CC-6: a level-lowering import asks first — decline keeps, OK restores deliberately',
  r6.atFive && r6.keptFive && r6.noteSaysKept && r6.restored, JSON.stringify(r6));

// ---- CT7 (COM-9): ordinary healing clamps at the known max; past it = the labeled override ----
const r7 = await page.evaluate(async (H) => {
  const { evs, reset, amt } = eval(H); const out = {};
  reset(); show('ops'); renderOps();
  document.getElementById('o-adhoc').value = 'Seat'; document.getElementById('o-adhp').value = '12'; opsAdhoc(); renderOps();
  const c = OPS.combat[0];
  window.__confirms = [false]; amt(0, 3); opsHP(0, 1);                     // her 12/12 + 3
  out.fullClamps = c.hp === 12 && evs('heal')[0].data.clamped === true && evs('heal')[0].data.amount === 0;
  c.hp = 9; renderOps();
  window.__confirms = [false]; amt(0, 5); opsHP(0, 1);                     // 9/12 + 5 → 12, applied 3
  out.partClamps = c.hp === 12 && evs('heal')[1].data.amount === 3;
  window.__confirms = [true]; amt(0, 3); opsHP(0, 1);                      // the GM override, labeled
  out.override = c.hp === 15 && evs('heal')[2].data.override === true;
  // unknown max: nothing known to exceed — no clamp, no dialog
  document.getElementById('o-adhoc').value = 'Mystery'; document.getElementById('o-adhp').value = ''; opsAdhoc(); renderOps();
  const m = OPS.combat[1]; window.__prompts = ['7']; amt(1, 5); opsHP(1, 1);
  out.unknownFree = m.hp === 12 && m.maxhp == null;
  return out;
}, HELPERS);
ck('CT7. COM-9: heal clamps at the known maximum; past-max is a labeled GM override; unknown max stays free',
  r7.fullClamps && r7.partClamps && r7.override && r7.unknownFree, JSON.stringify(r7));

// ---- CT8 (COM-10): ties break by MODIFIER then a persisted die — never by seat order ----
const r8 = await page.evaluate(async (H) => {
  const { reset } = eval(H); const out = {};
  reset(); show('ops');
  const mk = (n, init, mod) => ({ id: 'c' + (++OPS.seq), src: 'x', name: n, init, initmod: mod, hp: 10, maxhp: 10, cond: [] });
  OPS.combat = [mk('LowMod', 14, 1), mk('HighMod', 14, 3)];                // her fixture: seat order favored A
  opsSort();
  out.modWins = OPS.combat[0].name === 'HighMod';
  OPS.combat = [mk('HighMod2', 14, 3), mk('LowMod2', 14, 1)];              // reversed fixture — same answer
  opsSort();
  out.orderFree = OPS.combat[0].name === 'HighMod2';
  // equal modifiers: the die decides ONCE and holds across re-sorts
  OPS.combat = [mk('TwinA', 14, 2), mk('TwinB', 14, 2)];
  opsSort(); const first = OPS.combat.map(c => c.name).join(',');
  const tbs = OPS.combat.map(c => c.tb);
  opsSort(); opsSort();
  out.persisted = OPS.combat.map(c => c.name).join(',') === first
    && OPS.combat.every(c => tbs.includes(c.tb));
  return out;
}, HELPERS);
ck('CT8. COM-10: higher modifier wins the tie regardless of seat order; the die persists across re-sorts',
  r8.modWins && r8.orderFree && r8.persisted, JSON.stringify(r8));

// ---- CT14 (CIP-2, Critical): a DECLINED import binds nothing ----
const r14 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, reset } = eval(H); const out = {};
  reset(); show('forge');
  ROSTER.push({ name: 'Morgan', ecl: 5, cgid: null, pid: 'p-legacy1' }); saveForge(); renderF();
  // the unrelated level-2 Morgan, declined
  window.__confirms = [false];
  forgeImport(mkFile([hero('Morgan', { id: 'cg-stranger', level: 2, currentHP: 10, maxHP: 10 })])); await tick();
  const legacy = ROSTER.find(p => p.name === 'Morgan');
  out.noBind = legacy.cgid == null && legacy.ecl === 5;            // her transferred identity is dead
  // a later renamed, higher-level submission under that id must APPEND
  forgeImport(mkFile([hero('Stranger Prime', { id: 'cg-stranger', level: 7 })])); await tick();
  out.independent = legacy.name === 'Morgan' && legacy.ecl === 5
    && ROSTER.some(p => p.cgid === 'cg-stranger' && p.name === 'Stranger Prime');
  // the ACCEPTED link still adopts (one row, id committed)
  reset(); show('forge');
  ROSTER.push({ name: 'Wren', ecl: 5, cgid: null, pid: 'p-legacy2' }); saveForge(); renderF();
  window.__confirms = [];
  forgeImport(mkFile([hero('Wren', { id: 'cg-wren', level: 5 })])); await tick();
  out.adopts = ROSTER.filter(p => p.name === 'Wren').length === 1 && ROSTER.find(p => p.name === 'Wren').cgid === 'cg-wren';
  return out;
}, HELPERS);
ck('CT14. CIP-2: a declined import transfers NO identity — the stranger appends; an accepted link still adopts',
  r14.noBind && r14.independent && r14.adopts, JSON.stringify(r14));

// ---- CT15 (CIP-6): an identity link is a real update — the departed hero returns to ONE seat ----
const r15 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, reset, amt } = eval(H); const out = {};
  reset(); show('forge');
  ROSTER.push({ name: 'Morgan', ecl: 5, cgid: null, pid: 'p-legacy3', hp: 25, maxhp: 25, con: 13, initmod: 2 }); saveForge(); renderF();
  show('ops'); opsParty(); renderOps();
  const seat = OPS.combat.find(x => x.name === 'Morgan');
  amt(OPS.combat.indexOf(seat), 11); opsHP(OPS.combat.indexOf(seat), -1);   // battle damage: 14
  out.wounded = seat.hp === 14;
  // the identified copy with IDENTICAL sheet fields — previously "unchanged"
  show('forge');
  forgeImport(mkFile([hero('Morgan', { id: 'cg-morgan', level: 5 })])); await tick();
  const note = document.querySelector('.importnote')?.textContent || '';
  out.linked = /1 updated/.test(note) && ROSTER.find(p => p.name === 'Morgan').cgid === 'cg-morgan'
    && seat.cgid === 'cg-morgan';                                   // the seat carries the link now
  forgeDropPC(ROSTER.findIndex(p => p.name === 'Morgan'));          // depart
  forgeImport(mkFile([hero('Morgan', { id: 'cg-morgan', level: 5 })])); await tick();   // return
  show('ops'); opsParty();
  const seats = OPS.combat.filter(x => x.src === 'pc' && x.name === 'Morgan');
  out.oneSeat = seats.length === 1 && seats[0] === seat && seats[0].hp === 14;   // her 14-and-24 twins are dead
  out.oneParticipant = opsParticipants().filter(x => x.name === 'Morgan').length === 1;
  return out;
}, HELPERS);
ck('CT15. CIP-6: the accepted unchanged match reconciles the SEAT — the returning hero has one seat at 14 HP',
  r15.wounded && r15.linked && r15.oneSeat && r15.oneParticipant, JSON.stringify(r15));

// ---- CT16 (IRO-4, Critical): the encounter library never rebuilds from a failed read ----
const r16 = await page.evaluate(async (H) => {
  const { reset } = eval(H); const out = {};
  reset(); show('forge');
  localStorage.removeItem('gmf_encounters');
  TRAY = [{ fam: 'wolf', vi: 0, n: 2 }];
  document.getElementById('f-encname').value = 'First'; forgeSave();
  TRAY = [{ fam: 'wolf', vi: 0, n: 1 }];
  document.getElementById('f-encname').value = 'Second'; forgeSave();
  out.two = JSON.parse(localStorage.getItem('gmf_encounters')).length === 2;
  // her erasure: a read failure during the third save
  const _get = localStorage.getItem.bind(localStorage);
  localStorage.getItem = (k) => { if (k === 'gmf_encounters') throw new Error('read fail'); return _get(k); };
  document.getElementById('f-encname').value = 'Third'; forgeSave();
  localStorage.getItem = _get;
  const lib = JSON.parse(localStorage.getItem('gmf_encounters'));
  out.refused = lib.length === 2 && document.getElementById('f-encname').value === 'Third';   // kept, draft intact
  forgeSave();                                                      // the retry lands exactly one
  out.retried = JSON.parse(localStorage.getItem('gmf_encounters')).length === 3
    && document.getElementById('f-encname').value === '';
  // a malformed library is never treated as empty — save and delete both refuse
  localStorage.setItem('gmf_encounters', '{bad');
  document.getElementById('f-encname').value = 'Lost'; forgeSave();
  out.saveSafe = localStorage.getItem('gmf_encounters') === '{bad';
  forgeDel(0);
  out.delSafe = localStorage.getItem('gmf_encounters') === '{bad';
  // stable-id deletion removes the RIGHT row
  localStorage.removeItem('gmf_encounters');
  TRAY = [{ fam: 'wolf', vi: 0, n: 1 }];
  document.getElementById('f-encname').value = 'A'; forgeSave();
  document.getElementById('f-encname').value = 'B'; forgeSave();
  const lib2 = JSON.parse(localStorage.getItem('gmf_encounters'));
  forgeDel(99, lib2[0].id);                                         // a wrong index, the right id
  const after = JSON.parse(localStorage.getItem('gmf_encounters'));
  out.byId = after.length === 1 && after[0].name === 'B';
  return out;
}, HELPERS);
ck('CT16. IRO-4: an unreadable library refuses the write (draft kept); malformed stays untouched; deletion goes by id',
  r16.two && r16.refused && r16.retried && r16.saveSafe && r16.delSafe && r16.byId, JSON.stringify(r16));

// ---- CT17 (IRO-17): a verify-read failure never duplicates the landed write ----
const r17 = await page.evaluate(async (H) => {
  const { reset } = eval(H); const out = {};
  reset(); show('forge');
  localStorage.removeItem('gmf_encounters'); localStorage.removeItem('gmf_enc_pending');
  TRAY = [{ fam: 'wolf', vi: 0, n: 4 }];
  // the write LANDS but its verification read fails
  const _get = localStorage.getItem.bind(localStorage);
  let arm = false;
  localStorage.getItem = (k) => { const v = _get(k); if (arm && k === 'gmf_encounters') { arm = false; throw new Error('verify read fail'); } return v; };
  document.getElementById('f-encname').value = 'Four';
  arm = false; const _origSet = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { const r = _origSet(k, v); if (k === 'gmf_encounters') arm = true; return r; };
  forgeSave();                                                      // lands, verify fails, draft kept
  localStorage.getItem = _get; localStorage.setItem = _origSet;
  out.kept = document.getElementById('f-encname').value === 'Four'
    && JSON.parse(localStorage.getItem('gmf_encounters')).length === 1;
  forgeSave();                                                      // her retry: used to append a twin
  const lib = JSON.parse(localStorage.getItem('gmf_encounters'));
  out.once = lib.length === 1 && lib[0].name === 'Four'
    && document.getElementById('f-encname').value === '';
  // two INTENTIONALLY identical encounters stay independent operations
  document.getElementById('f-encname').value = 'Four'; forgeSave();
  const lib2 = JSON.parse(localStorage.getItem('gmf_encounters'));
  out.deliberate = lib2.length === 2 && lib2[0].id !== lib2[1].id;
  forgeDel(99, lib2[0].id);
  out.delById = JSON.parse(localStorage.getItem('gmf_encounters')).length === 1;
  return out;
}, HELPERS);
ck('CT17. IRO-17: the retry recognizes its landed write (one row per operation); deliberate twins stay independent',
  r17.kept && r17.once && r17.deliberate && r17.delById, JSON.stringify(r17));

// ---- CT18 (CAM-5, Critical): a rename-and-reimport cannot overwrite the GM's adjudication ----
const r18 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, evs, reset, amt } = eval(H); const out = {};
  reset(); show('forge');
  forgeImport(mkFile([hero('Mara', { attrs: [10, 10, 12, 10, 10, 10] })])); await tick();   // sheet CON 12
  show('ops'); opsParty(); renderOps();
  const seat = OPS.combat.find(x => x.name === 'Mara');
  window.__prompts = ['18']; opsConSet(OPS.combat.indexOf(seat));                 // the GM adjudicates CON 18
  out.gmSet = seat.con === 18 && seat.conSrc === 'GM-set' && seat.conImported === 12;
  renderOps(); amt(OPS.combat.indexOf(seat), 38); opsHP(OPS.combat.indexOf(seat), -1);   // 25 → −13: DYING at CON 18
  out.dying = opsStateOf(seat) === 'dying' && evs('death').length === 0;
  // her killer: rename + reimport restored 12 under the GM label → death, no event
  show('forge');
  forgeImport(mkFile([hero('Mara the Red', { id: 'cg-Mara', attrs: [10, 10, 12, 10, 10, 10] })])); await tick();   // the SAME hero, renamed
  out.held = seat.con === 18 && seat.conSrc === 'GM-set' && seat.name === 'Mara the Red'
    && opsStateOf(seat) === 'dying' && evs('death').length === 0;
  OPS = null; opsLoad();                                                          // reload
  const back = OPS.combat.find(x => x.name === 'Mara the Red');
  out.reload = back.con === 18 && opsStateOf(back) === 'dying';
  // the DELIBERATE withdrawal: previewed, recorded once
  show('ops'); renderOps();
  window.__prompts = ['sheet']; window.__confirms = [true];
  opsConSet(OPS.combat.indexOf(back));
  out.withdrawn = back.con === 12 && back.conSrc === 'printed'
    && opsStateOf(back) === 'dead' && back.dead === true
    && OPS.events.filter(e => e.kind === 'death').length === 1;                   // the transition, exactly once
  return out;
}, HELPERS);
ck('CT18. CAM-5: the GM-set CON survives rename/reimport/reload; withdrawal is deliberate, previewed, recorded once',
  r18.gmSet && r18.dying && r18.held && r18.reload && r18.withdrawn, JSON.stringify(r18));

// ---- CT19 (CAM-6): one transition procedure — no revival by any ordinary route ----
const r19 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, evs, reset, amt } = eval(H); const out = {};
  // route 1: a CON adjudication that crosses the death line latches
  reset(); show('ops'); renderOps();
  document.getElementById('o-adhoc').value = 'Hero'; document.getElementById('o-adhp').value = '20'; opsAdhoc();
  const c = OPS.combat[0]; c.con = 16; c.conSrc = 'printed'; renderOps();
  amt(0, 33); opsHP(0, -1);                                                       // 20 → −13: dying at CON 16
  out.dying = opsStateOf(c) === 'dying' && evs('death').length === 0;
  window.__prompts = ['12']; opsConSet(0);                                        // the adjudication crosses −12
  out.latched = opsStateOf(c) === 'dead' && c.dead === true && evs('death').length === 1;
  renderOps(); amt(0, 14); opsHP(0, 1);                                           // her +14: no ordinary revival
  out.noRevive = c.hp === 1 && opsStateOf(c) === 'dead' && evs('death').length === 1;
  // route 2: arriving already deceased — no invented killing blow
  reset(); show('forge');
  forgeImport(mkFile([hero('Fallen', { attrs: [10, 10, 12, 10, 10, 10], currentHP: -13, maxHP: 25 })])); await tick();
  show('ops'); opsParty(); renderOps();
  const f = OPS.combat.find(x => x.name === 'Fallen');
  out.arrived = f.dead === true && opsStateOf(f) === 'dead' && evs('death').length === 0;
  renderOps(); amt(OPS.combat.indexOf(f), 14); opsHP(OPS.combat.indexOf(f), 1);
  out.importNoRevive = f.hp === 1 && opsStateOf(f) === 'dead';
  window.__confirms = [true]; opsRevive(OPS.combat.indexOf(f));                   // the authorized return
  out.revived = !f.dead && opsStateOf(f) === 'up';
  // route 3: destruction latches for the CON-less too
  document.getElementById('o-adhoc').value = 'Golem'; document.getElementById('o-adhp').value = '12'; opsAdhoc(); renderOps();
  const g = OPS.combat.find(x => x.name === 'Golem');
  window.__prompts = ['-']; opsConSet(OPS.combat.indexOf(g)); renderOps();
  amt(OPS.combat.indexOf(g), 12); opsHP(OPS.combat.indexOf(g), -1);               // destroyed at 0
  out.destroyed = g.destroyed === true && opsStateOf(g) === 'destroyed';
  renderOps(); amt(OPS.combat.indexOf(g), 5); opsHP(OPS.combat.indexOf(g), 1);    // her reversal is dead
  out.staysDestroyed = opsStateOf(g) === 'destroyed';
  // route 4: a sheet refresh that legitimately crosses the line records ONE transition
  reset(); show('forge');
  forgeImport(mkFile([hero('Wren', { attrs: [10, 10, 16, 10, 10, 10] })])); await tick();
  show('ops'); opsParty(); renderOps();
  const w = OPS.combat.find(x => x.name === 'Wren');
  amt(OPS.combat.indexOf(w), 38); opsHP(OPS.combat.indexOf(w), -1);               // −13: dying at CON 16
  show('forge');
  forgeImport(mkFile([hero('Wren', { attrs: [10, 10, 12, 10, 10, 10] })])); await tick();   // the sheet's CON drops to 12
  out.refreshOnce = w.con === 12 && w.dead === true
    && OPS.events.filter(e => e.kind === 'death').length === 1;                   // her death-without-an-event is dead
  return out;
}, HELPERS);
ck('CT19. CAM-6: every entry route runs the one transition — latch, no ordinary revival, destruction included, arrival-deceased silent',
  r19.dying && r19.latched && r19.noRevive && r19.arrived && r19.importNoRevive && r19.revived && r19.destroyed && r19.staysDestroyed && r19.refreshOnce, JSON.stringify(r19));

// ---- CT20 (CA-6, Critical): the type gate — nothing writes before the shape is known ----
const r20 = await page.evaluate(async (H) => {
  const { mkFile, tick, reset } = eval(H); const out = {};
  reset(); show('forge');
  const before = () => JSON.stringify([ROSTER.length, OPS.combat.length]);
  const b0 = before();
  const note = () => document.querySelector('.importnote')?.textContent || '';
  forgeImport(mkFile({ _eeScenario: 1, name: 'Demo City', sixLevels: { tech: 7 } })); await tick();
  out.scenario = before() === b0 && /SCENARIO/.test(note());                      // her Demo City seat is dead
  forgeImport(mkFile({ _eeHomebrew: 1, feats: [{ name: 'Trial Step' }] })); await tick();
  out.homebrew = before() === b0 && /HOMEBREW/.test(note());
  forgeImport(mkFile({ seed: 'ee-creature', fam: 'Wolf' })); await tick();
  out.seed = before() === b0 && /CREATURE SEED/.test(note());
  forgeImport(mkFile({ id: 's-x', events: [], combat: [], seq: 0, round: 0 })); await tick();
  out.session = before() === b0 && /SESSION/.test(note());
  forgeImport(mkFile([{ name: 'Ghost' }])); await tick();                         // a bare name is not a hero
  out.bareName = before() === b0;
  forgeImport(mkFile([{ name: 'Old Hero', classes: [{ name: 'Fighter', level: 3 }] }])); await tick();
  const sparse = (() => { forgeImport(mkFile([{ name: 'Sparse', id: 'cg-sparse' }])); return true; })(); await tick();
  out.legacy = ROSTER.some(p => p.name === 'Old Hero') && ROSTER.some(p => p.name === 'Sparse');   // the reviewed route survives
  return out;
}, HELPERS);
ck('CT20. CA-6: scenario/homebrew/seed/session files redirect with an explanation; bare names refuse; sparse legacy heroes still import',
  r20.scenario && r20.homebrew && r20.seed && r20.session && r20.bareName && r20.legacy, JSON.stringify(r20));

// ---- CT21 (PPP-1): deep routing — wrappers, members and empty stores ----
const r21 = await page.evaluate(async (H) => {
  const { mkFile, tick, hero, reset } = eval(H); const out = {};
  reset(); show('forge');
  localStorage.removeItem('gmf_roster'); localStorage.removeItem('gmf_tray');
  const note = () => document.querySelector('.importnote')?.textContent || '';
  forgeImport(mkFile({ kind: 'ee-publication', name: 'Salt Meridian', classes: [] })); await tick();
  out.pub = ROSTER.length === 0 && /unrecognized|publication/i.test(note());      // her seated publication is dead
  forgeImport(mkFile({ _kind: 'ee-homebrew-gear', name: 'Armory', id: 'a1' })); await tick();
  out.armory = ROSTER.length === 0 && /ARMORY/.test(note());                      // her armory participant is dead
  forgeImport(mkFile([hero('Ada'), { _eeScenario: 1, id: 'sc1', name: 'Salt Coast', scales: {} }])); await tick();
  out.mixed = ROSTER.length === 0 && /MIXES/.test(note());                        // Ada + Salt Coast rejects WHOLE
  out.noKeys = localStorage.getItem('gmf_roster') == null && localStorage.getItem('gmf_tray') == null;   // a rejected import writes nothing
  forgeImport(mkFile([hero('Ada')])); await tick();
  out.heroYes = ROSTER.length === 1 && localStorage.getItem('gmf_roster') != null;
  return out;
}, HELPERS);
ck('CT21. PPP-1: publication/armory/mixed files reject whole with nothing written; the genuine hero still enters',
  r21.pub && r21.armory && r21.mixed && r21.noKeys && r21.heroYes, JSON.stringify(r21));

await browser.close();
const realErrors = errors.filter(e => !/favicon|net::ERR/i.test(e));
console.log(`== GMF CONTINUITY: ${pass}/${pass + fail} == · ${realErrors.length} page errors`);
if (realErrors.length) console.log(realErrors.slice(0, 5).join('\n'));
process.exit(fail === 0 && realErrors.length === 0 ? 0 : 1);
