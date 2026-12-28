// _probe_levelloss.mjs — §313: THE LEVEL-LOSS LEDGER (batch 7: Astra's
// PD-10/11 + her 5a procedure; Adam's rulings 2026-12-18 — the PP mechanic
// [2×/1×, sequential, floor 0], last-chronological actual loss, R10
// Restoration-restores). Sources: FF pp.525/533, HH pp.337/371/536/621.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8827, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8827/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof negLevelTotal === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 340))); } catch (e) { mark(id, false, String(e).slice(0, 340)); } };

await page.evaluate(() => {
  window.__choices = [];
  window.openChoiceModal = (title, opts, cb) => {
    if (__choices.length && opts && opts.length) { const w = __choices.shift(); return cb(w === null ? null : (opts.find(o => o.includes(w)) || opts[0])); }
    cb(opts && opts.length ? opts[0] : null);
  };
  window.__confirms = [];
  window.confirmModal = async () => (__confirms.length ? __confirms.shift() : true);
  window.confirm = () => (__confirms.length ? __confirms.shift() : true);
  window.__qb = (steps, name) => {
    const r = qdBespokeBuild({ steps, sixLevels: { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r.char;
  };
  window.openCastOptions = async (o) => ({ extra: 0, hl: 0, oc: 0, chosen: [], base: o.baseCost, total: o.baseCost, augPicks: null });
  window.__drain = (c, n, src) => {
    if (!Array.isArray(c.negLevels)) c.negLevels = [];
    const id = 'nl_p' + Math.random().toString(36).slice(2, 8);
    c.negLevels.push({ id, source: src || 'Wight slam', kind: 'drain', count: n, dc: 14, at: 'probe' });
    save();
    return id;
  };
});

// ================= LL1 — the −1 quartet rides the ledger =================
await t('LL1. FF p.525: −1 per negative level on saves, attacks and skills — and it lifts when the levels go', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'LL1');
  const sb0 = computeStatBlock(c);
  __drain(c, 2);
  const sb2 = computeStatBlock(c);
  const saves = sb2.fort.total === sb0.fort.total - 2 && sb2.ref.total === sb0.ref.total - 2 && sb2.will.total === sb0.will.total - 2;
  const sk0 = (computeSkillMiscBonuses(c)['Climb'] || {}).total || 0;
  const skills = sk0 === -2;                                    // the overlay lands on every real row
  c.negLevels = [];
  save();
  const sbBack = computeStatBlock(c);
  const lifts = sbBack.fort.total === sb0.fort.total;
  return (saves && skills && lifts) || { saves, skills, sk0, lifts };
});

// ================= LL2 — −5 HP per level, a capacity change =================
await t('LL2. −5 HP per negative level — capacity moves both bars and returns whole', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'LL2');
  const m0 = c.maxHP, h0 = c.currentHP;
  __drain(c, 2);
  const down = c.maxHP === m0 - 10 && c.currentHP === h0 - 10;
  c.negLevels = [];
  save();
  const back = c.maxHP === m0 && c.currentHP === h0;
  return (down && back) || { down, back, m0, m: c.maxHP };
});

// ================= LL3 — Adam's PP mechanic, his worked example =================
await t('LL3. the PP mechanic: Wizard 12 — one drain keeps the 6th and pays 22; the second crosses and pays 11 more', () => {
  const c = __qb([{ name: 'Wizard', levels: 12 }], 'LL3');
  c.attrs[3] = 20; save();
  const pp0 = computeCasterStats(c).arcane.ppMax;
  const tier0 = getCasterPoolsInfo(c).arcane.maxPowerLvl;
  __drain(c, 1);
  const st1 = computeCasterStats(c);
  const oneTier = getCasterPoolsInfo(c).arcane.maxPowerLvl === 6;   // effective 11th still casts 6th
  const onePP = st1.arcane.ppMax === pp0 - 22;                      // two castings of the 6th (2 × 11)
  c.negLevels[0].count = 2; save();
  const st2 = computeCasterStats(c);
  const twoTier = getCasterPoolsInfo(c).arcane.maxPowerLvl === 5;   // effective 10th loses the 6th
  const twoPP = st2.arcane.ppMax === pp0 - 33;                      // + one casting of the former 6th (11)
  c.negLevels = []; save();
  const restored = computeCasterStats(c).arcane.ppMax === pp0 && getCasterPoolsInfo(c).arcane.maxPowerLvl === tier0;
  return (tier0 === 6 && oneTier && onePP && twoTier && twoPP && restored)
    || { tier0, oneTier, onePP, twoTier, twoPP, restored, pp0, pp1: st1.arcane.ppMax, pp2: st2.arcane.ppMax };
});

// ================= LL4 — Enervation expires, no save ever =================
await t('LL4. Enervation: a timed entry simply lapses — no save, no permanence (HH p.536)', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'LL4');
  c.negLevels = [{ id: 'nl_e1', source: 'Enervation CL 9', kind: 'enervation', count: 2, expiresAt: Date.now() + 3600000, at: 'probe' }];
  save();
  const active = negLevelTotal(c) === 2;
  c.negLevels[0].expiresAt = Date.now() - 1000;
  const lapsed = negLevelTotal(c) === 0;                         // the read-side filter is the truth
  return (active && lapsed) || { active, lapsed };
});

// ================= LL5 — the failed save becomes the FF p.533 unwind =================
await t('LL5. a FAILED 24 h save = one actual level lost — the last attained, with the full printed unwind', async () => {
  const c = __qb([{ name: 'Fighter', levels: 8 }], 'LL5');
  const m0 = c.maxHP, rolls0 = c.hpRolls.length, attrs0 = c.attrs.slice(), spent0 = skillPointsSpentOf(c);
  const id = __drain(c, 1, 'Spectre touch');
  __confirms.length = 0;                                         // default-true: the unwind confirms its target
  await llAdjudicate(id, false);
  const lvl = c.classes.find(e => e.name === 'Fighter').level === 7 && c.totalLvl === 7;
  const roll = c.hpRolls.length === rolls0 - 1;
  const xp = c.xp === 24500 && c.xpNext === xpThreshold(8);      // the midpoint of the 7th band ((21000+28000)/2 — FF p.533; Astra's 12500 was the 6→5 case)
  const hi = attrs0.indexOf(Math.max(...attrs0));
  const bump = c.attrs[hi] === attrs0[hi] - 1;                   // level 8 was a 4th-boundary: the highest score pays (FF's fallback)
  const ledgerClear = negLevelTotal(c) === 0;                    // the negative level converted, not stacked
  const snap = Array.isArray(c.lostLevels) && c.lostLevels.length === 1 && c.lostLevels[0].className === 'Fighter';
  const budget = skillPointsSpentOf(c) <= computeSkillPointBudget(c);   // the FF rank fallback balanced the books
  return (lvl && roll && xp && bump && ledgerClear && snap && budget)
    || { lvl, roll, xp, bump, ledgerClear, snap, budget, xpNow: c.xp };
});

// ================= LL6 — R10: Restoration returns the OLD level as it was =================
await t('LL6. Restoration (R10): the snapshot returns — Hit Die, attribute, ranks, XP floor — nothing reselected', async () => {
  const c = chars.find(x => x.id === curId);                     // continue LL5's character
  const before = { maxHP: c.maxHP, rolls: c.hpRolls.length, attr: c.attrs.slice(), spent: skillPointsSpentOf(c) };
  const snap = c.lostLevels[0];
  __confirms.length = 0;                                         // within the window, confirmed
  await llRestoration();
  const lvl = c.classes.find(e => e.name === 'Fighter').level === 8 && c.totalLvl === 8;
  const roll = c.hpRolls.length === before.rolls + 1;
  const hp = c.maxHP === before.maxHP + (snap.hpDelta || 0);
  const attr = snap.attrIdx == null || c.attrs[snap.attrIdx] === before.attr[snap.attrIdx] + 1;
  const xp = c.xp === xpThreshold(8);                            // max(current, the restored level's minimum)
  const snapGone = c.lostLevels.length === 0;
  return (lvl && roll && hp && attr && xp && snapGone) || { lvl, roll, hp, attr, xp, snapGone, xpNow: c.xp };
});

// ================= LL7 — the cybernetic access lock (HH p.337, PD-11) =================
await t('LL7. cybernetic overload: the chosen power locks at BOTH cast doors and lifts with the implants', async () => {
  const c = __qb([{ name: 'Psion', levels: 10 }], 'LL7');
  c.attrs[3] = 20;
  c.powers = [{ name: 'Affinity Field', pool: 'psionic' }, { name: 'Energy Push (aka Energy Charge)', pool: 'psionic' }];
  c.attrs[2] = 10;                                               // CON 10: max 1 attachment
  c.cybernetics = [{ n: 'Skill Implant', param: 'Hide' }, { n: 'Skill Implant', param: 'Climb' }];
  save();
  const overloaded = cyberExcess(c) >= 1;
  await llCyberLockPick();                                       // the stub picks the first power — the PLAYER'S seat in a real session
  const locked = c.cyberPowerLock && c.cyberPowerLock.name === 'Affinity Field';
  const pp0 = getPoolPPState(c, 'psionic').current;
  await castPowerAt(0);                                          // the locked power refuses
  const refused = getPoolPPState(c, 'psionic').current === pp0;
  await castPowerAt(1);                                          // the OTHER power is untouched
  const othersFree = getPoolPPState(c, 'psionic').current < pp0;
  c.cybernetics = [{ n: 'Skill Implant', param: 'Hide' }];       // the excess implant comes out
  save();
  renderLevelLoss(c);                                            // the panel notices and lifts the lock
  const lifts = !c.cyberPowerLock;
  return (overloaded && locked && refused && othersFree && lifts)
    || { overloaded, locked, refused, othersFree, lifts, lock: c.cyberPowerLock };
});

// ========== §316 — batch B (CC-8/CC-7/CC-9; the 12-28 sitting) ==========
await t('LL8. CC-8: a failed save\'s obligation SURVIVES cancel — and resolves exactly once', async () => {
  const c = __qb([{ name: 'Fighter', levels: 8 }], 'LL8');
  const id = __drain(c, 1, 'Wight slam');
  __confirms.length = 0; __confirms.push(false);                 // the unwind's confirm declined...
  __choices.length = 0; __choices.push(null);                    // ...and the picker cancelled
  await llAdjudicate(id, false);
  const e = c.negLevels.find(x => x.id === id);
  const owed = e && e.pendingLoss === 1 && e.count === 1
    && c.classes.find(x => x.name === 'Fighter').level === 8
    && !(c.lostLevels || []).length;                             // nothing mutated, the debt stands
  __confirms.length = 0; __choices.length = 0;                   // resume: commit
  await llResolvePendingLoss(id);
  const committed = c.classes.find(x => x.name === 'Fighter').level === 7
    && (c.lostLevels || []).length === 1
    && !(c.negLevels || []).some(x => x.id === id);              // the entry cleared ON the commit
  await llResolvePendingLoss(id);                                // a second resolve is a no-op
  const once = c.classes.find(x => x.name === 'Fighter').level === 7 && c.lostLevels.length === 1;
  return (owed && committed && once) || { owed, committed, once, e };
});

await t('LL9. CC-7: the event log IS the chronology — Fighter advanced last loses, not the array\'s tail Rogue', async () => {
  const c = __qb([{ name: 'Fighter', levels: 3 }], 'LL9');
  c.classes.push({ name: 'Rogue', tier: 'basic', level: 1 });
  c.totalLvl = 4; c.xp = xpThreshold(5); c.xpNext = xpThreshold(5); save();
  // advance Fighter 3→4 through the real level-up: the EVENT records it
  _pendingLevelUp = { char: c, options: [{ kind: 'advance', idx: 0, label: 'Fighter (Lvl 3→4)', classRef: c.classes[0] }], choice: null, newClassTier: 'basic', newClassName: null, careerPathException: false, hpRoll: 7, hpDieSize: 10 };
  _pendingLevelUp.choice = _pendingLevelUp.options[0];
  lvlupRenderClassChoice();
  __confirms.length = 0;
  lvlupCommit(true);
  const ev = (c.levelEvents || [])[c.levelEvents.length - 1];
  const recorded = ev && ev.className === 'Fighter' && ev.level === 4 && ev.hpRoll === 7;
  const rollsN = c.hpRolls.length;
  // the drain-failed unwind targets FIGHTER (the event), not Rogue (the tail)
  const id = __drain(c, 1, 'Spectre touch');
  __confirms.length = 0;                                         // confirm the event-named default
  await llAdjudicate(id, false);
  const fighterLost = c.classes.find(x => x.name === 'Fighter').level === 3
    && c.classes.find(x => x.name === 'Rogue').level === 1;
  const rollOwned = c.hpRolls.length === rollsN - 1 && c.lostLevels[0].hpRoll === 7;   // the event's own die left
  const eventPopped = !(c.levelEvents || []).some(x => x === ev);
  return (recorded && fighterLost && rollOwned && eventPopped) || { recorded, fighterLost, rollOwned, eventPopped, ev };
});

await t('LL10. CC-9: a redirected loss restores IN ORDER — index, first flag, and the dice walk intact', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'LL10');
  c.classes.push({ name: 'Rogue', tier: 'basic', level: 4 });
  c.totalLvl = 5; save();
  const order0 = c.classes.map(e => e.name + e.level + (e.first ? 'F' : '')).join(',');
  const rolls0 = c.hpRolls.slice();
  const id = __drain(c, 1, 'Vampire slam');
  __confirms.length = 0; __confirms.push(false);                 // decline the default…
  __choices.length = 0; __choices.push('Fighter');               // …and redirect to Fighter 1 (the first class)
  await llAdjudicate(id, false);
  const removed = !c.classes.some(e => e.name === 'Fighter') && c.lostLevels[0].entryIdx === 0 && c.lostLevels[0].first === true;
  __confirms.length = 0; __choices.length = 0;
  await llRestoration();                                         // R10: the snapshot returns AT ITS INDEX
  const order1 = c.classes.map(e => e.name + e.level + (e.first ? 'F' : '')).join(',');
  const rolls1 = c.hpRolls.join(',') === rolls0.join(',');
  return (removed && order1 === order0 && rolls1) || { removed, order0, order1, rolls1 };
});

await t('LL11. CC-10: an OWED level is no longer adjudicable — no erasure, no double charge, one commit', async () => {
  const c = __qb([{ name: 'Fighter', levels: 5 }], 'LL11');
  const id = __drain(c, 1, 'Wraith touch');
  __confirms.length = 0; __confirms.push(false);                 // fail, then abandon the unwind
  __choices.length = 0; __choices.push(null);
  await llAdjudicate(id, false);
  const e = c.negLevels.find(x => x.id === id);
  const owed = e && e.count === 1 && e.pendingLoss === 1;
  // her erasure: a late "passed" removed the whole obligation at level 5
  await llAdjudicate(id, true);
  const noErase = c.negLevels.some(x => x.id === id)
    && c.negLevels.find(x => x.id === id).pendingLoss === 1
    && c.classes.find(x => x.name === 'Fighter').level === 5;
  // her double charge: a second "failed" made two losses payable
  await llAdjudicate(id, false);
  const noDouble = c.negLevels.find(x => x.id === id).pendingLoss === 1;
  // the rendered panel offers no save for a fully-owed entry — only resolve
  renderTracker();
  const panel = (document.getElementById('tr-levelloss') || {}).innerHTML || '';
  const noButtons = !/llAdjudicate\('.{0,24}', true\)/.test(panel) && /llResolvePendingLoss/.test(panel);
  // overlapping resolves commit exactly once
  __confirms.length = 0; __choices.length = 0;
  await Promise.all([llResolvePendingLoss(id), llResolvePendingLoss(id)]);
  const once = c.classes.find(x => x.name === 'Fighter').level === 4
    && (c.lostLevels || []).length === 1
    && !(c.negLevels || []).some(x => x.id === id);
  // Restoration's bulk clear cannot erase a standing debt
  const id2 = __drain(c, 2, 'Spectre touch');
  __confirms.length = 0; __confirms.push(false); __choices.length = 0; __choices.push(null);
  await llAdjudicate(id2, false);                                // one of the two is now owed
  __choices.length = 0; __choices.push('Remove negative');
  await llRestoration();
  const e2 = (c.negLevels || []).find(x => x.id === id2);
  const debtStands = e2 && e2.pendingLoss === 1 && e2.count === 1;
  return (owed && noErase && noDouble && noButtons && once && debtStands) || { owed, noErase, noDouble, noButtons, once, debtStands };
});

await t('LL12. CC-11: Restoration heals the chronology AT ITS PLACE — events, dice and the next default target', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'LL12');
  // her fixture: Fighter 4 / Rogue 1, latest events Rogue then Fighter,
  // rolls [10,6,7,3,8] — all five event-era (pre = 0)
  c.classes = [{ name: 'Fighter', tier: 'basic', level: 4, first: true }, { name: 'Rogue', tier: 'basic', level: 1 }];
  c.totalLvl = 5; c.xp = xpThreshold(5); c.xpNext = xpThreshold(6);
  c.hpRolls = [10, 6, 7, 3, 8];
  c.levelEvents = [
    { className: 'Fighter', tier: 'basic', level: 1, hpRoll: 10, at: 'p' },
    { className: 'Fighter', tier: 'basic', level: 2, hpRoll: 6, at: 'p' },
    { className: 'Fighter', tier: 'basic', level: 3, hpRoll: 7, at: 'p' },
    { className: 'Rogue',  tier: 'basic', level: 1, hpRoll: 3, at: 'p' },
    { className: 'Fighter', tier: 'basic', level: 4, hpRoll: 8, at: 'p' },
  ];
  save();
  const id = __drain(c, 1, 'Vampire slam');
  __confirms.length = 0; __confirms.push(false);                 // decline the default (Fighter, the last event)…
  __choices.length = 0; __choices.push('Rogue');                 // …redirect to Rogue
  await llAdjudicate(id, false);
  const removed = !c.classes.some(x => x.name === 'Rogue') && c.hpRolls.join(',') === '10,6,7,8';
  __confirms.length = 0; __choices.length = 0;                   // Restoration (the only option; window confirmed)
  await llRestoration();
  const rollsBack = c.hpRolls.join(',') === '10,6,7,3,8';        // her reorder: [10,6,7,8,3]
  const evOrder = (c.levelEvents || []).map(ev => ev.className[0] + ev.level).join(',');
  const eventsBack = evOrder === 'F1,F2,F3,R1,F4';               // her reorder: …,F4,R1
  // the next DEFAULT loss points at Fighter again, not the re-pushed Rogue
  const id2 = __drain(c, 1, 'Wight slam');
  __confirms.length = 0; __choices.length = 0;                   // accept the event-named default
  await llAdjudicate(id2, false);
  const nextDefault = c.classes.find(x => x.name === 'Fighter').level === 3
    && c.classes.find(x => x.name === 'Rogue').level === 1;
  return (removed && rollsBack && eventsBack && nextDefault) || { removed, rollsBack, eventsBack, evOrder, nextDefault, rolls: c.hpRolls.join(',') };
});

await t('LL13. IRO-1: every durable checkpoint is settled or untouched — a reload can never double a loss; a failed settlement persists nothing', async () => {
  const fix = () => {
    const c = __qb([{ name: 'Fighter', levels: 4 }], 'LL13');
    c.attrs[0] = 14; c.attrsBase = c.attrs.slice();
    c.hpRolls = [10, 6, 7, 8]; c.maxHP = 31; c.currentHP = 17;
    c.xp = 9500; c.xpNext = xpThreshold(5); c.totalLvl = 4;
    delete c.levelEvents; save();
    return c;
  };
  const shape = (x) => ({
    lvl: (x.classes.find(e => e.name === 'Fighter') || {}).level || 0,
    xp: x.xp, str: x.attrs[0], ecl: x.ecl, next: x.xpNext,
    snaps: (x.lostLevels || []).length,
    owed: (x.negLevels || []).reduce((s, e) => s + (e.pendingLoss || 0), 0),
  });
  // capture EVERY roster write during the failed-save flow
  let c = fix();
  const writes = [];
  const _set = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { if (k === 'dxd20v2_chars') writes.push(v); return _set(k, v); };
  const id = __drain(c, 1, 'Wight slam');
  __confirms.length = 0; __choices.length = 0;                   // accept the default target
  await llAdjudicate(id, false);
  localStorage.setItem = _set;
  // §321 (IRO-16): the FIRST settled write already carries ECL 3 and next XP
  // 6,000 — the Sheet displays it without repairing it.
  const settled = (x) => x.lvl === 3 && x.xp === 4500 && x.str === 13 && x.snaps === 1 && x.owed === 0 && x.ecl === 3 && x.next === 6000;
  const owedCk = (x) => x.lvl === 4 && x.xp === 9500 && x.str === 14 && x.snaps === 0 && x.owed === 1;
  const pristine = (x) => x.lvl === 4 && x.xp === 9500 && x.str === 14 && x.snaps === 0 && x.owed === 0;   // the drain landed, no save failed yet
  const untouched = (x) => owedCk(x);
  const states = writes.map(w => shape(JSON.parse(w).find(x => x.name === 'LL13')));
  // her table's two poisoned checkpoints (level 3 / 9,500 / owed 1 and
  // level 3 / 4,500 / owed 1) must not exist — every write is pre-decision,
  // owed-and-untouched, or fully settled
  const atomic = states.length >= 2 && states.some(owedCk) && states.some(settled)
    && states.every(s => settled(s) || owedCk(s) || pristine(s));
  // REOPEN each checkpoint and resolve any owed loss: every branch ends
  // settled (owed checkpoints) or exactly where it stood (the others)
  let reopened = true;
  for (const w of writes) {
    const roster = JSON.parse(w);
    chars.length = 0; for (const x of roster) chars.push(x);
    curId = chars.find(x => x.name === 'LL13').id; save();
    const cc = chars.find(x => x.id === curId);
    const owedE = (cc.negLevels || []).find(e => (e.pendingLoss || 0) > 0);
    __confirms.length = 0; __choices.length = 0;
    if (owedE) { await llResolvePendingLoss(owedE.id); if (!settled(shape(cc))) { reopened = false; break; } }   // her reload took Fighter 4 to 2
    else if (!settled(shape(cc)) && !pristine(shape(cc))) { reopened = false; break; }
  }
  // a FORCED settlement error persists nothing — the debt stands, memory rolls back
  c = fix();
  const id2 = __drain(c, 1, 'Spectre touch');
  __confirms.length = 0; __confirms.push(false); __choices.length = 0; __choices.push(null);
  await llAdjudicate(id2, false);                                // owed, unsettled
  const e2 = c.negLevels.find(x => x.id === id2);
  Object.defineProperty(e2, 'pendingLoss', { get: () => 1, set: () => { throw new Error('boom'); }, configurable: true });
  __confirms.length = 0; __choices.length = 0;
  await llResolvePendingLoss(id2);                               // the commit throws
  const after = chars.find(x => x.name === 'LL13');
  const rolledBack = untouched(shape(after));                    // memory = the last durable state
  const disk = shape(JSON.parse(localStorage.getItem('dxd20v2_chars')).find(x => x.name === 'LL13'));
  const diskClean = untouched(disk);
  __confirms.length = 0; __choices.length = 0;                   // and the retry settles cleanly
  await llResolvePendingLoss((after.negLevels || []).find(e => (e.pendingLoss || 0) > 0).id);
  const retried = settled(shape(chars.find(x => x.name === 'LL13')));
  return (atomic && reopened && rolledBack && diskClean && retried) || { atomic, reopened, rolledBack, diskClean, retried, states };
});

await t('LL14. IRO-5 (Adam\'s decision 1): the wound RIDES the capacity change — loss, Restoration, and intervening events', async () => {
  const mk = () => {
    const c = __qb([{ name: 'Fighter', levels: 4 }], 'LL14');
    c.attrs[2] = 10; c.attrsBase = c.attrs.slice();               // CON 10: the Hit-Die delta is the roll alone
    c.hpRolls = [10, 6, 7, 8]; c.maxHP = 31; c.currentHP = 17;
    c.xp = 9500; c.xpNext = xpThreshold(5); c.totalLvl = 4; delete c.levelEvents; save();
    return c;
  };
  const lose = async (c) => { const id = __drain(c, 1, 'Wight'); __confirms.length = 0; __choices.length = 0; await llAdjudicate(id, false); };
  const restore = async () => { __confirms.length = 0; __choices.length = 0; await llRestoration(); };
  // her core expectation: 17/31 → 9/23 → 17/31 (the old code gave 17/23 → 25/31)
  let c = mk();
  await lose(c);
  const down = c.currentHP === 9 && c.maxHP === 23;
  await restore();
  const back = c.currentHP === 17 && c.maxHP === 31;
  // a second cycle has NO drift (her 31/31 signature)
  await lose(c); await restore();
  const stable = c.currentHP === 17 && c.maxHP === 31;
  // intervening damage: 9/23, 3 more damage, restore → 14/31
  c = mk(); await lose(c);
  c.currentHP -= 3; save();
  await restore();
  const damaged = c.currentHP === 14 && c.maxHP === 31;
  // intervening healing: 9/23 + 2 → restore → 19/31
  c = mk(); await lose(c);
  c.currentHP += 2; save();
  await restore();
  const healed = c.currentHP === 19 && c.maxHP === 31;
  return (down && back && stable && damaged && healed) || { down, back, stable, damaged, healed, hp: c.currentHP + '/' + c.maxHP };
});

await t('LL15. IRO-14: the temporary drain releases before the permanent loss prices — the floor never clips the die', async () => {
  const run = async (rolls, maxHP, curHP, expDrain, expSettled) => {
    const c = __qb([{ name: 'Wizard', levels: rolls.length }], 'LL15');
    c.attrs[2] = 10; c.attrsBase = c.attrs.slice();
    c.hpRolls = rolls.slice(); c.maxHP = maxHP; c.currentHP = curHP;
    c.totalLvl = rolls.length; c.xp = xpThreshold(rolls.length); c.xpNext = xpThreshold(rolls.length + 1);
    delete c.levelEvents; save();
    const id = __drain(c, 1, 'Wight'); save();                     // the choke-point reconciler applies −5
    const drained = (c.currentHP + '/' + c.maxHP) === expDrain;
    __confirms.length = 0; __choices.length = 0;
    await llAdjudicate(id, false);                                 // fail → the actual loss settles
    const settled = (c.currentHP + '/' + c.maxHP) === expSettled;
    __confirms.length = 0; __choices.length = 0;
    await llRestoration();
    const restored = (c.currentHP + '/' + c.maxHP) === (curHP + '/' + maxHP);
    return { drained, settled, restored, at: c.currentHP + '/' + c.maxHP };
  };
  const a = await run([4, 4], 8, 6, '1/3', '2/4');                 // her first fixture: observed 4/6 before the fix
  const b2 = await run([4, 1, 4], 9, 7, '2/4', '3/5');             // her second: observed 4/6
  return (a.drained && a.settled && a.restored && b2.drained && b2.settled && b2.restored) || { a, b2 };
});

await t('LL16. IRO-15: losing the CON-granting level re-prices every surviving die — and Restoration returns it all', async () => {
  const mk = (con, maxHP, curHP) => {
    const c = __qb([{ name: 'Fighter', levels: 4 }], 'LL16');
    c.attrs = [10, 10, con, 10, 10, 10]; c.attrsBase = c.attrs.slice();
    c.hpRolls = [10, 6, 7, 8]; c.maxHP = maxHP; c.currentHP = curHP;
    c.totalLvl = 4; c.xp = 9500; c.xpNext = xpThreshold(5);
    delete c.levelEvents; save();
    return c;
  };
  const lose = async (c) => { const id = __drain(c, 1, 'Wight'); __confirms.length = 0; __choices.length = 0; await llAdjudicate(id, false); };
  const restore = async () => { __confirms.length = 0; __choices.length = 0; await llRestoration(); };
  // her fixture: CON 16 is the boundary attribute — 41/43 → 27/29 (observed 30/32)
  let c = mk(16, 43, 41);
  await lose(c);
  const down = c.currentHP === 27 && c.maxHP === 29 && c.attrs[2] === 15;
  await restore();
  const back = c.currentHP === 41 && c.maxHP === 43 && c.attrs[2] === 16;
  // her control: CON 15 → 14 keeps the +2 modifier — 37/39 → 27/29
  c = mk(15, 39, 37);
  await lose(c);
  const control = c.currentHP === 27 && c.maxHP === 29;
  // her intervening-damage case: −3 after the loss → 38/43 restored
  c = mk(16, 43, 41);
  await lose(c);
  c.currentHP -= 3; save();
  await restore();
  const wounded = c.currentHP === 38 && c.maxHP === 43;
  return (down && back && control && wounded) || { down, back, control, wounded, at: c.currentHP + '/' + c.maxHP };
});

await t('LL17. IRO-18 (Adam\'s ruling): loss and Restoration XP price at the RESULTING ECL — RLM and Mutant levels count', async () => {
  const run = async (race, mp, eclBefore) => {
    const c = __qb([{ name: 'Fighter', levels: 4 }], 'LL17');
    if (race !== 'Human') c.race = race;
    if (mp) { c.mpGrants = [{ amount: mp, note: 'probe' }]; }
    c.attrs[2] = 10; c.attrsBase = c.attrs.slice();
    delete c.levelEvents;
    refreshEclXp(c);
    c.xp = xpThreshold(eclBefore) + 500; save();                     // her: 500 above the starting floor
    if (c.ecl !== eclBefore) return { bad: 'fixture ecl ' + c.ecl };
    const id = __drain(c, 1, 'Wight');
    __confirms.length = 0; __choices.length = 0;
    await llAdjudicate(id, false);
    const lostXp = c.xp, lostNext = c.xpNext, lostEcl = c.ecl;
    __confirms.length = 0; __choices.length = 0;
    await llRestoration();
    return { lostXp, lostNext, lostEcl, backXp: c.xp, backNext: c.xpNext, backEcl: c.ecl };
  };
  const T = (e) => xpThreshold(e);
  const mid = (e) => Math.round((T(e) + T(e + 1)) / 2);
  // her five fixtures: Human / Aasimar / ML+1 / ML+2 / Aasimar+ML+2
  const rows = [
    ['Human', 0, 4], ['Aasimar', 0, 5], ['Human', 10, 5], ['Human', 20, 6], ['Aasimar', 20, 7],
  ];
  for (const [race, mp, e] of rows) {
    const r = await run(race, mp, e);
    const ok = r.lostEcl === e - 1 && r.lostXp === mid(e - 1) && r.lostNext === T(e)
      && r.backEcl === e && r.backXp === T(e) && r.backNext === T(e + 1);
    if (!ok) return { race, mp, e, r, want: { xp: mid(e - 1), floor: T(e) } };
  }
  // XP legitimately earned above the floor survives Restoration
  const c = __qb([{ name: 'Fighter', levels: 4 }], 'LL17b');
  c.attrs[2] = 10; delete c.levelEvents; refreshEclXp(c); c.xp = T(4) + 500; save();
  const id = __drain(c, 1, 'Wight');
  __confirms.length = 0; __choices.length = 0;
  await llAdjudicate(id, false);
  c.xp += 3000; save();                                              // earned while level 3 (above T(4)=6000? 4500+3000=7500 > 6000)
  __confirms.length = 0; __choices.length = 0;
  await llRestoration();
  const kept = c.xp === 7500;                                        // the floor never steals earned XP
  return kept || { kept, xp: c.xp };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
