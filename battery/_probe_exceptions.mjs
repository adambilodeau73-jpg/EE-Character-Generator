// _probe_exceptions.mjs — §323: THE REGISTER'S LAW (phase 0 cut 2: Astra's
// CAM-3/4/7/8/9 + IRO-6/11 — evidence is never deleted, conduct resolves only
// by Atonement, the recheck runs the original test, budget coverage is
// scope-true, decisions are keyed by substance, gate approvals stage with
// their ranks, refusals revert to the previous value, refused saves never
// navigate).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8835, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8835/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof computeResourceState === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 340))); } catch (e) { mark(id, false, String(e).slice(0, 340)); } };

await page.evaluate(() => {
  window.__confirms = []; window.__confirmCount = 0;
  window.confirmModal = async () => { window.__confirmCount++; return (__confirms.length ? __confirms.shift() : true); };
  window.confirm = () => (__confirms.length ? __confirms.shift() : true);
  window.__choices = [];
  window.openChoiceModal = (title, opts, cb) => {
    if (__choices.length && opts && opts.length) { const w = __choices.shift(); return cb(w === null ? null : (opts.find(o => o.includes(w)) || opts[0])); }
    cb(opts && opts.length ? opts[0] : null);
  };
  window.__qb = (steps, name, six) => {
    const r = qdBespokeBuild({ steps, sixLevels: six || { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    return r.char;
  };
  window.__gated = SKILLS.find(s => s.req && /tech/i.test(String(s.req)) && typeof meetsSkillReq === 'function');
});

// ---- X1 (CAM-9/IRO-6): the gate is character-scoped; refusal reverts to the previous value ----
await t('X1. CAM-9: one hero\'s acknowledgement never covers another; a durable exception silences only its own hero', async () => {
  const sk = __gated; if (!sk) return { note: 'no gated skill found' };
  const six = { arcane: 0, divine: 0, heroic: 0, mutation: 0, psionic: 0, tech: 1 };
  const A = __qb([{ name: 'Fighter', levels: 1 }], 'XA', six);
  const B = __qb([{ name: 'Fighter', levels: 1 }], 'XB', six);
  chars.length = 0; chars.push(A, B); curId = A.id; save();
  _scenarioGateAcknowledged.clear(); for (const k in _skillGateDrafts) delete _skillGateDrafts[k];
  __confirmCount = 0; __confirms.length = 0; __confirms.push(true);
  const okA = await checkScenarioGateOnRankChange(sk, 1, A);          // A accepts
  const promptedA = __confirmCount === 1 && okA === true;
  const staged = !!_skillGateDrafts[A.id + '|' + sk.n] && !(A.gmExceptions || []).some(x => x.target === sk.n);   // staged, not committed
  __confirms.push(false);
  const okB = await checkScenarioGateOnRankChange(sk, 1, B);          // B is asked FRESH — her leak is dead
  const promptedB = __confirmCount === 2 && okB === false;
  // the durable approval: B carries a recorded exception → silent pass
  B.gmExceptions = [{ type: 'skill', scope: 'gate', target: sk.n, missing: ['x'], grantedAt: 'p' }];
  const okB2 = await checkScenarioGateOnRankChange(sk, 1, B);
  const durable = okB2 === true && __confirmCount === 2;
  // A's second touch this session: no re-prompt (acknowledged), still true
  const okA2 = await checkScenarioGateOnRankChange(sk, 2, A);
  const debounced = okA2 === true && __confirmCount === 2;
  return (promptedA && staged && promptedB && durable && debounced) || { promptedA, staged, promptedB, durable, debounced };
});

// ---- X2 (IRO-6 + IRO-11): staged commits ride the save; discard leaves no record; a refused save never navigates ----
await t('X2. IRO-6/11: the gate exception commits WITH the saved ranks; a discard records nothing; a refused save returns false', async () => {
  const sk = __gated; if (!sk) return { note: 'no gated skill' };
  const six = { arcane: 0, divine: 0, heroic: 0, mutation: 0, psionic: 0, tech: 1 };
  const c = __qb([{ name: 'Fighter', levels: 4 }], 'XC', six);
  chars.length = 0; chars.push(c); curId = c.id; save();
  _scenarioGateAcknowledged.clear(); for (const k in _skillGateDrafts) delete _skillGateDrafts[k];
  showPage('skills'); renderSkills();
  // accept the gate, then DISCARD the draft
  __confirms.length = 0; __confirms.push(true);
  await checkScenarioGateOnRankChange(sk, 1, c);
  _skBaseline = { id: c.id, skills: Object.assign({}, c.skills) };
  _skDiscard();
  const noRecord = !(c.gmExceptions || []).some(x => x.target === sk.n)
    && !_skillGateDrafts[c.id + '|' + sk.n]
    && !_scenarioGateAcknowledged.has(c.id + '|' + sk.n);            // the next attempt asks again
  // accept again and SAVE — the exception and the rank commit together
  __confirms.length = 0; __confirms.push(true);
  await checkScenarioGateOnRankChange(sk, 1, c);
  const el = document.getElementById('skr-' + sk.n.replace(/[^a-z0-9]/gi, '_'));
  if (!el) return { note: 'no input for ' + sk.n };
  el.value = '1';
  const saved = saveSkills();
  const committed = saved === true && (c.skills[sk.n] || 0) === 1
    && (c.gmExceptions || []).some(x => x.target === sk.n && x.scope === 'gate');
  // IRO-11: an over-cap allocation refuses AND reports it
  renderSkills();
  const el2 = document.getElementById('skr-' + sk.n.replace(/[^a-z0-9]/gi, '_'));
  el2.value = '99';
  const refused = saveSkills() === false && (c.skills[sk.n] || 0) === 1;
  return (noRecord && committed && refused) || { noRecord, committed, refused, saved };
});

// ---- X3 (CAM-8): budget coverage is scope-true ----
await t('X3. CAM-8: a gate or prereq waiver never covers a budget overspend; only budget-scoped (and live) exceptions do', () => {
  const gateEx = { type: 'skill', scope: 'gate', target: 'Computer Use', missing: ['scenario gate: Tech ≥ 5 (here: 1)'] };
  const budgetEx = { type: 'skill', scope: 'budget', target: 'Skill points', missing: ['overspend approved'] };
  const prereqEx = { type: 'feat', target: 'Feat: Improved Initiative', missing: ['DEX 11 < 13'] };
  const slotEx = { type: 'feat-slot', target: 'Improved Initiative', missing: ['8 feats vs 7 slots'] };
  const withdrawn = Object.assign({}, budgetEx, { status: 'withdrawn' });
  const gateNo = computeResourceState(100, 8, 'skill', [gateEx]) === 'error';     // her 100-vs-8 "covered" is dead
  const budgetYes = computeResourceState(100, 8, 'skill', [budgetEx]) === 'warning';
  const prereqNo = computeResourceState(8, 7, 'feat', [prereqEx]) === 'error';    // the category leak is dead
  const slotYes = computeResourceState(8, 7, 'feat', [slotEx]) === 'warning';
  const withdrawnNo = computeResourceState(100, 8, 'skill', [withdrawn]) === 'error';   // CAM-7's withdrawal recheck
  const legacy = computeResourceState(8, 7, 'feat', [{ type: 'feat', target: 'x', missing: ['over the feat slot budget'] }]) === 'warning';
  return (gateNo && budgetYes && prereqNo && slotYes && withdrawnNo && legacy) || { gateNo, budgetYes, prereqNo, slotYes, withdrawnNo, legacy };
});

// ---- X4 (CAM-7): the recheck runs the ORIGINAL test ----
await t('X4. CAM-7: an over-slots waiver is never "Now Met"; gates, the Hero rule and occupations recheck their own inputs', () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'XD', { arcane: 0, divine: 0, heroic: 8, mutation: 0, psionic: 0, tech: 1 });
  c.attrs[0] = 8;
  const sk = __gated;
  const out = {};
  out.slotStaysOpen = recheckGMException({ type: 'feat-slot', target: 'Improved Initiative', missing: ['8 vs 7 slots'] }, c) === 'open';   // her Now Met is dead
  out.prereqOpen = recheckGMException({ type: 'feat', target: 'Feat: Power Attack', missing: ['STR 8 < 13'] }, c) === 'open';
  c.attrs[0] = 14;
  out.prereqMet = recheckGMException({ type: 'feat', target: 'Feat: Power Attack', missing: ['STR 8 < 13'] }, c) === 'met';               // her passing control
  out.gateOpen = sk ? recheckGMException({ type: 'skill', scope: 'gate', target: sk.n, missing: ['gate'] }, c) === 'open' : true;
  const c9 = Object.assign({}, c, { sixLevels: { arcane: 9, divine: 9, heroic: 9, mutation: 9, psionic: 9, tech: 9 } });
  out.gateMet = sk ? recheckGMException({ type: 'skill', scope: 'gate', target: sk.n, missing: ['gate'] }, c9) === 'met' : true;          // Scales 0→9
  out.heroOpen = recheckGMException({ type: 'class', target: 'Heroic 8 PC without a Hero class', missing: ['Hero class mandatory'] }, c) === 'open';
  const c5 = Object.assign({}, c, { sixLevels: Object.assign({}, c.sixLevels, { heroic: 5 }) });
  out.heroMet = recheckGMException({ type: 'class', target: 'Heroic 8 PC without a Hero class', missing: ['Hero class mandatory'] }, c5) === 'met';   // her HS8→HS5
  out.conductOpen = recheckGMException({ type: 'class', target: 'Conduct (Druid Atonement)', missing: ['wore metal'] }, c9) === 'open';   // only Atonement resolves
  out.historical = recheckGMException({ type: 'class', target: 'Class: X (basic)', missing: ['Career Path override'] }, c) === 'historical';
  out.occOpen = recheckGMException({ type: 'class', target: 'Occupation prerequisite: Colonist', missing: ['Tech 1 < required 3'] }, c) === 'open';
  out.occMet = recheckGMException({ type: 'class', target: 'Occupation prerequisite: Colonist', missing: ['Tech 1 < required 3'] }, c9) === 'met';
  return Object.values(out).every(Boolean) || out;
});

// ---- X5 (CAM-3/4): evidence survives; Atonement is an adjudication, scoped to its incident ----
await t('X5. CAM-3/4: denial records and the debt stands; a grant resolves ONLY its incident and keeps the entry; withdrawal preserves history', async () => {
  const c = __qb([{ name: 'Fighter', levels: 2 }], 'XE');
  c.druidAtonement = { at: 'p' };
  c.exClass = { Paladin: { at: 'p' } };
  c.gmExceptions = [
    { type: 'class', target: 'Conduct (Druid Atonement)', missing: ['wore Duralloy'], grantedAt: 'p' },
    { type: 'class', target: 'Conduct (Ex-Paladin)', missing: ['alignment slipped'], grantedAt: 'p' },
    { type: 'skill', scope: 'gate', target: 'Computer Use', missing: ['gate'], grantedAt: 'p' },
  ];
  chars.length = 0; chars.push(c); curId = c.id; save();
  // DENIED: the debt stands, the event records
  __choices.length = 0; __choices.push('DENIED');
  await clearGMException(0);
  const denied = !!c.druidAtonement && c.gmExceptions.length === 3 && !c.gmExceptions[0].status
    && (c.gmExceptions[0].events || []).some(e => e.act === 'atonement-denied');
  // GRANTED: only the Druid incident resolves; the Paladin debt stands; the ENTRY stays
  __choices.length = 0; __choices.push('GRANTED');
  await clearGMException(0);
  const granted = !c.druidAtonement && !!(c.exClass && c.exClass.Paladin)
    && c.gmExceptions.length === 3 && c.gmExceptions[0].status === 'resolved'
    && (c.gmExceptions[0].events || []).some(e => e.act === 'atonement-granted');
  // a resolved entry is history — no further clearing
  await clearGMException(0);
  const kept = c.gmExceptions.length === 3 && c.gmExceptions[0].status === 'resolved';
  // a non-conduct entry WITHDRAWS with its evidence intact (her vanished HS8 record is dead)
  __confirms.length = 0; __confirms.push(true);
  await clearGMException(2);
  const withdrawn = c.gmExceptions.length === 3 && c.gmExceptions[2].status === 'withdrawn'
    && (c.gmExceptions[2].events || []).some(e => e.act === 'withdrawn');
  return (denied && granted && kept && withdrawn) || { denied, granted, kept, withdrawn };
});

// ---- X6 (CAM-9): decisions merge by substance ----
await t('X6. CAM-9: Colonist-at-TS1 and Colonist-at-TS2 are two decisions — both persist; identical substance still dedupes', () => {
  const a = { type: 'class', target: 'Occupation prerequisite: Colonist', missing: ['Tech 1 < required 3'], grantedAt: 'p1' };
  const b = { type: 'class', target: 'Occupation prerequisite: Colonist', missing: ['Tech 2 < required 3'], grantedAt: 'p2' };
  const two = mergeGMExceptions([a], [b]).length === 2;              // her dropped TS2 decision is dead
  const one = mergeGMExceptions([a], [Object.assign({}, a, { grantedAt: 'p3' })]).length === 1;   // same substance keeps the original date
  return (two && one) || { two, one };
});

// ---- X7 (CAM-10): the feat flow stages every consequence ----
await t('X7. CAM-10: declining capacity discards the accepted prereq relief — a feat that never arrived leaves no waiver', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'XF');
  c.attrs[0] = 8; c.attrsBase = c.attrs.slice();
  c.feats = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map(n => ({ name: 'Probe Filler ' + n }));   // well over budget
  chars.length = 0; chars.push(c); curId = c.id; save();
  const f0 = c.feats.length;
  __confirms.length = 0; __confirms.push(true, false);            // accept the prereq relief, DECLINE capacity
  await pickAndAddFeat('Power Attack');
  const noFeat = c.feats.length === f0 && !c.feats.some(f => f.name === 'Power Attack');
  const noWaiver = !(c.gmExceptions || []).some(x => /Power Attack/.test(x.target || ''));   // her surviving waiver is dead
  __confirms.length = 0; __confirms.push(true, true);             // accept both → everything commits together
  await pickAndAddFeat('Power Attack');
  const landed = c.feats.some(f => f.name === 'Power Attack')
    && (c.gmExceptions || []).some(x => x.target === 'Feat: Power Attack')
    && (c.gmExceptions || []).some(x => x.target === 'Feat (over budget): Power Attack' && x.scope === 'budget');
  return (noFeat && noWaiver && landed) || { noFeat, noWaiver, landed };
});

// ---- X8 (IRO-2 + CAM-10b): the purchase is one atomic operation ----
await t('X8. IRO-2/CAM-10b: a cancelled purchase charges and logs nothing; a completed one commits payment + delivery + journal in ONE write', async () => {
  const c = __qb([{ name: 'Fighter', levels: 3 }], 'XG');
  c.wealthScore = 10; c.funds = 100000; c.items = []; c.log = [];
  chars.length = 0; chars.push(c); curId = c.id; save();
  // the Duralloy false log: accept the out-of-era door, cancel the purchase
  __confirms.length = 0; __confirms.push(true);                   // the ⚑ out-of-era door
  window.__choices = [null];                                      // …then CANCEL at provenance
  await addItemToChar('weapon', 'Longsword', 'main_hand', { substance: 'Duralloy' });
  const cancelled = c.funds === 100000 && c.items.length === 0
    && !(c.log || []).some(l => /Duralloy|Purchased/.test(l.text));   // her acquisition-that-never-happened is dead
  // the completed purchase: capture every roster write — payment and delivery land TOGETHER
  const writes = [];
  const _set = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { if (k === 'dxd20v2_chars') writes.push(v); return _set(k, v); };
  __confirms.length = 0; __confirms.push(true);
  window.__choices = ['Purchased'];
  await addItemToChar('weapon', 'Longsword', 'main_hand', { substance: 'Duralloy' });
  localStorage.setItem = _set;
  const shapes = writes.map(w => { const x = JSON.parse(w).find(y => y.name === 'XG'); return [x.funds, (x.items || []).length]; });
  const atomic = shapes.length >= 1 && shapes.every(([f, n]) => (f === 100000 && n === 0) || (f < 100000 && n === 1));   // never paid-without-delivery
  const done = c.items.length === 1 && c.funds < 100000
    && (c.log || []).some(l => /Purchased Longsword/.test(l.text))
    && (c.log || []).some(l => /Duralloy/.test(l.text));          // the staged journal flushed with the commit
  return (cancelled && atomic && done) || { cancelled, atomic, done, shapes };
});

// ---- X9 (IRO-10): power-gate reasons stage; removal withdraws the authority ----
await t('X9. IRO-10: a declined later gate records nothing; both accepted reasons commit once; removal withdraws the active authority', async () => {
  const c = __qb([{ name: 'Fighter', levels: 2 }], 'XH');
  chars.length = 0; chars.push(c); curId = c.id; save();
  const spell = (typeof SPELLS_DB !== 'undefined' && SPELLS_DB.find(s => s.name === 'Meteor Swarm')) || { name: 'Probe Bolt' };
  const opt = { pool: 'arcane', lvl: 9, token: 'Sor/Wiz 9', gated: true };
  __confirms.length = 0; __confirms.push(true, false);            // accept gate 1, DECLINE the key-score gate
  await finishAddPower(c, spell, opt);
  const nothing = !(c.powers || []).some(x => x.name === spell.name)
    && !(c.gmExceptions || []).some(x => x.target === `Power/Spell: ${spell.name}`);   // her surviving first permission is dead
  __confirms.length = 0; __confirms.push(true, true, true, true, true);
  await finishAddPower(c, spell, opt);
  const exs = (c.gmExceptions || []).filter(x => x.target === `Power/Spell: ${spell.name}`);
  const both = (c.powers || []).some(x => x.name === spell.name) && exs.length >= 2
    && new Set(exs.map(x => (x.missing || [])[0])).size === exs.length;               // distinct reasons, never collapsed
  const idx = c.powers.findIndex(x => x.name === spell.name);
  __confirms.length = 0; __confirms.push(true);
  await removePowerAt(idx);
  const withdrawn = exs.every(x => x.status === 'withdrawn');                          // history stays, authority ends
  return (nothing && both && withdrawn) || { nothing, both, withdrawn, n: exs.length };
});

// ---- X10 (PDI-8): a pending grant is bound to its subject ----
await t('X10. PDI-8: the mid-choice character switch applies NOTHING to anyone; a fresh valid confirmation applies once', async () => {
  const ada = __qb([{ name: 'Fighter', levels: 4 }], 'Ada');
  const other = __qb([{ name: 'Fighter', levels: 4 }], 'Other');
  ada.attrs[0] = 14; other.attrs[0] = 14;
  chars.length = 0; chars.push(ada, other); curId = ada.id; save();
  homebrewFeats.length = 0;
  homebrewFeats.push({ name: 'Bright Eye', family: 'Heritage', desc: 'x', adj: [0, 0, 0, 0, 0, 0], choose: { n: 2, count: 1 }, grants: ['Improved Initiative'], waive: true, free: true });
  hbRenderList();
  hbGrant(0);                                                    // the chooser opens for Ada…
  curId = other.id;                                              // …her clone/switch happens mid-choice
  hbChoosePick(0);                                               // STR
  const neither = ada.attrs[0] === 14 && other.attrs[0] === 14
    && !(ada.feats || []).some(f => f.name === 'Bright Eye' || f.name === 'Improved Initiative')
    && !(other.feats || []).some(f => f.name === 'Bright Eye' || f.name === 'Improved Initiative');   // her Other-at-16 is dead
  curId = ada.id;                                                // the fresh, valid confirmation
  hbGrant(0); hbChoosePick(0);
  const once = ada.attrs[0] === 16 && (ada.feats || []).some(f => f.name === 'Bright Eye')
    && (ada.feats || []).some(f => f.name === 'Improved Initiative')
    && other.attrs[0] === 14 && !(other.feats || []).length;
  return (neither && once) || { neither, once, a: ada.attrs[0], o: other.attrs[0] };
});

// ---- X11 (PDI-9): CON grants are capacity changes — the wound rides, the reversal prices at current HD ----
await t('X11. PDI-9: grant/revoke round-trips every start (wounds, zero, negative); the reversal uses the CURRENT Hit Dice', async () => {
  const mk = (cur) => {
    const c = __qb([{ name: 'Fighter', levels: 4 }], 'XI');
    c.attrs[2] = 10; c.attrsBase = c.attrs.slice(); c.maxHP = 31; c.currentHP = cur; c.totalLvl = 4;
    chars.length = 0; chars.push(c); curId = c.id; save();
    return c;
  };
  const r = { name: 'Stout Heart', family: 'Heritage', adj: [0, 0, 2, 0, 0, 0], grants: [], waive: true, free: true };
  const out = {};
  // her four rows, as the LAW expects them
  for (const [start, g, back] of [[31, 35, 31], [25, 29, 25], [0, 4, 0], [-3, 1, -3]]) {
    const c = mk(start);
    hbApplyGrant(c, r, null);
    const ge = c.currentHP === g && c.maxHP === 35;
    hbReverseEntry(c, c.feats.find(f => f._hb));
    c.feats = c.feats.filter(f => !f._hb);
    const be = c.currentHP === back && c.maxHP === 31;
    if (!ge || !be) return { start, got: c.currentHP + '/' + c.maxHP, afterGrant: ge, afterRevoke: be };
  }
  // her damage-between case: 25/31 → 29/35 → −3 → revoke → 22/31
  let c = mk(25);
  hbApplyGrant(c, r, null);
  c.currentHP -= 3; save();
  hbReverseEntry(c, c.feats.find(f => f._hb)); c.feats = c.feats.filter(f => !f._hb);
  out.wound = c.currentHP === 22 && c.maxHP === 31;
  // her HD-change case: granted at 4 HD, revoked at 6 — the reversal prices −6, not the 4-point stamp
  c = mk(31);
  hbApplyGrant(c, r, null);                                      // 35/35 at 4 HD
  c.totalLvl = 6; c.maxHP += 12; c.currentHP += 12; save();      // two levels later (die 5 + the granted mod)
  hbReverseEntry(c, c.feats.find(f => f._hb)); c.feats = c.feats.filter(f => !f._hb);
  out.hd = c.maxHP === 41 && c.currentHP === 41;                 // 47 − 6 (six applicable HD), her stamp gave −4
  return (out.wound && out.hd) || out;
});

// ---- X12 (PDI-10): zero is a value ----
await t('X12. PDI-10: an unrelated adjustment never turns a legitimate 0 into 10 — in either direction', () => {
  const c = __qb([{ name: 'Fighter', levels: 2 }], 'XJ');
  c.attrs[0] = 0; c.attrs[1] = 0; c.attrs[2] = 10; c.attrsBase = c.attrs.slice();
  chars.length = 0; chars.push(c); curId = c.id; save();
  const r = { name: 'Probe Vigor', family: 'Heritage', adj: [0, 0, 2, 0, 0, 0], grants: [], waive: true, free: true };
  hbApplyGrant(c, r, null);
  const applied = c.attrs[0] === 0 && c.attrs[1] === 0 && c.attrs[2] === 12;   // her STR 0 → 10 is dead
  hbReverseEntry(c, c.feats.find(f => f._hb)); c.feats = c.feats.filter(f => !f._hb);
  const reversed = c.attrs[0] === 0 && c.attrs[1] === 0 && c.attrs[2] === 10;
  return (applied && reversed) || { applied, reversed, attrs: c.attrs.slice(0, 3) };
});

// ---- X13 (PDI-11): rendering never erases an owned companion ----
await t('X13. PDI-11: a missing definition flags the card (name and id kept); only the item\'s real departure removes it', async () => {
  const c = __qb([{ name: 'Fighter', levels: 3 }], 'XK');
  chars.length = 0; chars.push(c); curId = c.id; save();
  await addItemToChar('equipment', 'Dog, guard', 'none', { skipPurchase: true });
  syncOwnedAnimals(c);
  const comp = (c.companions || []).find(x => x.kind === 'owned');
  if (!comp) return { note: 'no companion created' };
  comp.name = 'Brine'; save();
  const cid = comp.id;
  const it = c.items.find(x => x.ref === 'Dog, guard');
  it.ref = 'Marsh Hound';                                        // the publication is absent — the definition can't resolve
  for (let i = 0; i < 3; i++) { syncOwnedAnimals(c); if (typeof renderSheet === 'function') renderSheet(); }   // her erasing render loop
  const kept = (c.companions || []).some(x => x.id === cid && x.name === 'Brine' && x.unresolved === true);
  it.ref = 'Dog, guard';                                         // the reference returns
  syncOwnedAnimals(c);
  const healed = (c.companions || []).some(x => x.id === cid && x.name === 'Brine' && !x.unresolved);   // same card, same name — her fresh unnamed dog is dead
  c.items = c.items.filter(x => x !== it);                       // the REAL departure: the item leaves
  syncOwnedAnimals(c);
  const departed = !(c.companions || []).some(x => x.id === cid);
  return (kept && healed && departed) || { kept, healed, departed };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
