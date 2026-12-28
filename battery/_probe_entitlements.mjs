// _probe_entitlements.mjs — §306: THE CHARACTER ENTITLEMENTS arc (Astra's
// CE-1–CE-9 study + supplement, 12-18; Adam's four gavels same day).
// Batch 1 = the two Criticals: CE-1 (Skill Focus's +3 was a dead letter —
// buildFeatBonuses never resolved param targets) and CE-2 (the cross-class
// purchase ledger evaporated on an unchanged edit-save). Failing-first
// against v9.30.2.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8825, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8825/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof saveCharacter === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 320))); } catch (e) { mark(id, false, String(e).slice(0, 320)); } };

await page.evaluate(() => {
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.__confirms = [];
  window.confirmModal = async () => (__confirms.length ? __confirms.shift() : true);
  window.confirm = () => (__confirms.length ? __confirms.shift() : true);
  window.__qb = (steps, name, six) => {
    const r = qdBespokeBuild({ steps, sixLevels: six || { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r.char;
  };
  window.__editSaveUnchanged = async () => { editCurrentChar(); await saveCharacter(); return chars.find(x => x.id === curId); };
  window.SIX_ALL5 = () => ({ arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 });
});

// ================= CE-1 — Skill Focus grants its +3 =================
await t('CE1a. Skill Focus (Climb) lands as skill:Climb +3 — and a weapon parameter never becomes a skill grant', () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'CE1a');
  c.feats = c.feats || [];
  c.feats.push({ name: 'Skill Focus', param: 'Climb' });
  c.feats.push({ name: 'Weapon Focus', param: 'Longsword' });   // control: param of another role
  const fb = buildFeatBonuses(c);
  const rows = fb['skill:Climb'] || [];
  const granted = rows.some(r => r.value === 3 && /Skill Focus/.test(r.label));
  const once = rows.filter(r => /Skill Focus/.test(r.label)).length === 1;
  const noLiteral = !fb['param'];                               // the literal key never leaks
  const noWeaponLeak = !Object.keys(fb).some(k => k.startsWith('skill:') && (fb[k] || []).some(r => /Weapon Focus/.test(r.label)));
  return (granted && once && noLiteral && noWeaponLeak) || { granted, once, noLiteral, noWeaponLeak, keys: Object.keys(fb) };
});

await t('CE1b. two instances, two skills, +3 each exactly once — and the rendered Skills total carries it', () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'CE1b');
  c.skills = { Climb: 2, Jump: 2 };
  const tot = (m, k) => (m[k] && m[k].total) || 0;
  const before = tot(computeSkillMiscBonuses(c), 'Climb');
  c.feats = (c.feats || []).concat([{ name: 'Skill Focus', param: 'Climb' }, { name: 'Skill Focus', param: 'Jump' }]);
  const misc = computeSkillMiscBonuses(c);
  const climb = tot(misc, 'Climb');
  const jump = tot(misc, 'Jump');
  const balance = tot(misc, 'Balance');
  return (climb === before + 3 && jump === before + 3 && balance === 0)
    || { before, climb, jump, balance };
});

// ================= CE-2 — the cross-class ledger survives the editor =================
await t('CE2. Fighter/Rogue with 2 cross-class Appraise ranks: three unchanged edit-saves keep the surcharge', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }, { name: 'Rogue', levels: 1 }], 'CE2');
  // the Fighter bought 2 Appraise ranks cross-class BEFORE Rogue made it a
  // class skill; 5 Climb ranks ride along (Astra's fixture)
  c.skills = Object.assign({}, c.skills, { Climb: 5, Appraise: 4 });
  c.skillsCC = { Appraise: 2 };
  save();
  const spent0 = (typeof skillPointsSpentOf === 'function') ? skillPointsSpentOf(chars.find(x => x.id === curId)) : null;
  let cc = null, spentN = null, c2 = null;
  for (let i = 0; i < 3; i++) c2 = await __editSaveUnchanged();
  cc = c2.skillsCC && c2.skillsCC.Appraise;
  spentN = (typeof skillPointsSpentOf === 'function') ? skillPointsSpentOf(c2) : null;
  const ranksKept = c2.skills && c2.skills.Appraise === 4 && c2.skills.Climb === 5;
  return (cc === 2 && ranksKept && spent0 === spentN)
    || { cc, ranksKept, spent0, spentN };
});

await t('CE2b. an EMPTY recorded ledger {} is a real record — it survives the editor without re-derivation', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }, { name: 'Rogue', levels: 1 }], 'CE2b');
  c.skills = Object.assign({}, c.skills, { Appraise: 3 });   // class skill via Rogue NOW
  c.skillsCC = {};                                            // recorded: nothing was ever cross-class
  save();
  const c2 = await __editSaveUnchanged();
  const stillEmpty = c2.skillsCC && Object.keys(c2.skillsCC).length === 0;
  return stillEmpty === true || { skillsCC: c2.skillsCC };
});

// ================= PD-6 + CE-7 — the rank gates (Adam's R5) =================
await t('PD6a. typed over-cap ranks refuse at Save — the Marketeer door closes at the source', async () => {
  const c = __qb([{ name: 'Rogue', levels: 1 }], 'PD6a');
  c.attrs[3] = 14; save();
  renderSkills();
  const set = (name, v) => { const el = document.getElementById('skr-' + name.replace(/[^a-z0-9]/gi, '_')); if (!el) throw new Error('no input: ' + name); el.value = String(v); };
  // Astra's exact fixture: 6 in each (caps are 5/5/5 class, 2 cross)
  set('Bluff', 6); set('Diplomacy', 6); set('Gather Information', 6); set('Survival', 6);   // Survival = cross-class for a Rogue (cap 2)
  saveSkills();
  const refused = (c.skills['Bluff'] || 0) !== 6 && (c.skills['Survival'] || 0) !== 6;
  // legal allocation saves normally
  renderSkills();
  set('Bluff', 4); set('Diplomacy', 4); set('Gather Information', 4); set('Survival', 2);
  saveSkills();
  const legal = c.skills['Bluff'] === 4 && c.skills['Survival'] === 2;
  return (refused && legal) || { refused, legal, bluff: c.skills['Bluff'], sv: c.skills['Survival'] };
});

await t('PD6b. class entry counts LEGAL ranks only — over-cap stored values cannot qualify Marketeer', () => {
  const classes = [{ name: 'Rogue', tier: 'basic', level: 1 }];
  // an irregular record claims 6 ranks at level 1 (cap 5): entry must refuse
  const bad = checkClassPrereqsFromArray('Marketeer', classes,
    { 'Bluff': 6, 'Diplomacy': 6, 'Gather Information': 6, 'Knowledge (Business)': 6 }, [], SIX_ALL5());
  const refused = bad.met === false && bad.missing.length > 0;
  // the legitimate road: Rogue 2's CLASS skills count at the full cap of 6
  // (Business stays cross-class-capped until Rogue 8 — EN14 proves that leg)
  const ok = checkClassPrereqsFromArray('Marketeer', [{ name: 'Rogue', tier: 'basic', level: 2 }],
    { 'Bluff': 6, 'Diplomacy': 6, 'Gather Information': 6, 'Knowledge (Business)': 6 }, [], SIX_ALL5());
  const skillRowsMet = !(ok.missing || []).some(m => /Bluff|Diplomacy|Gather/.test(m));
  return (refused && skillRowsMet) || { refused, skillRowsMet, missing: bad.missing.slice(0, 4) };
});

await t('PD6c. aggregate SP overspend hard-refuses even when every row is under its cap', async () => {
  const c = __qb([{ name: 'Rogue', levels: 1 }], 'PD6c');
  save();
  const budget = computeSkillPointBudget(c);
  renderSkills();
  // fill class skills at the per-row cap (5) until the total clearly exceeds the budget
  const names = ['Bluff', 'Diplomacy', 'Gather Information', 'Hide', 'Move Silently', 'Listen', 'Search', 'Spot', 'Climb', 'Balance', 'Escape Artist', 'Tumble', 'Open Lock', 'Disable Device', 'Sleight of Hand', 'Appraise'];
  let planned = 0;
  for (const n of names) {
    const el = document.getElementById('skr-' + n.replace(/[^a-z0-9]/gi, '_'));
    if (el) { el.value = '5'; planned += 5; }
  }
  if (planned <= budget) return { note: 'fixture too small', planned, budget };
  const before = skillPointsSpentOf(c);
  saveSkills();
  const after = skillPointsSpentOf(c);
  return (after === before) || { before, after, budget, planned };
});

// ========== §307 — THE ENTITLEMENTS ENGINE (batch 3: CE-3/4/5/6 + PD-1/2/3 + R3) ==========
await t('EN1. PD-1: feat USE reads effective scores — Dodge and the declared stance stand down at 12, wake at 14', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'EN1');
  c.attrs[0] = 14; c.attrs[1] = 14;
  c.feats = (c.feats || []).concat([{ name: 'Power Attack' }, { name: 'Dodge' }]);
  c.combatDecl = { pa: 1, ce: 0 };
  const acRows = () => ((buildFeatBonuses(c)['ac']) || []).filter(r => /Dodge/.test(r.label)).length;
  const home = acRows() === 1 && combatDecl(c).pa === 1;
  c.attrDmg = [2, 2, 0, 0, 0, 0];                              // effective STR/DEX 12
  const dodgeSleeps = acRows() === 0;
  const stanceStands = combatDecl(c).pa === 0;                 // neither penalty nor benefit
  const declKept = (c.combatDecl.pa || 0) === 1;               // the record survives
  const cleave = checkFeatPrereqs('Cleave', c);
  const cleaveWarns = cleave.met === false;                    // acquisition reads effective too
  c.attrDmg = [0, 0, 0, 0, 0, 0];
  const wakes = acRows() === 1 && combatDecl(c).pa === 1;      // once, no duplication
  return (home && dodgeSleeps && stanceStands && declKept && cleaveWarns && wakes)
    || { home, dodgeSleeps, stanceStands, declKept, cleaveWarns, wakes };
});

await t('EN2. PD-2: removal severs the chain; dormancy does not — the Dodge line', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'EN2');
  c.attrs[1] = 18;
  c.feats = (c.feats || []).concat([{ name: 'Dodge' }, { name: 'Improved Dodge' }, { name: 'Advanced Dodge' }]);
  const acTotal = () => ((buildFeatBonuses(c)['ac']) || []).filter(r => /Dodge/.test(r.label)).reduce((s, r) => s + r.value, 0);
  const full = acTotal() === 3;
  // REMOVAL: Dodge off the record → the whole line sleeps (unanchored)
  const saved = c.feats;
  c.feats = c.feats.filter(f => f.name !== 'Dodge');
  const severed = acTotal() === 0;
  c.feats = saved;
  const restored = acTotal() === 3;
  // DORMANCY: DEX 16 — Dodge (13) and Improved (15) stand, Advanced (17)
  // sleeps on its OWN requirement; the dormant chain still anchors
  c.attrDmg = [0, 2, 0, 0, 0, 0];
  const graded = acTotal() === 2;
  c.attrDmg = [0, 0, 0, 0, 0, 0];
  return (full && severed && restored && graded) || { full, severed, restored, graded };
});

await t('EN3. PD-3 + R3: the Melee Smash tree — removal cascades, and the Strong Hero floor sleeps the tree', () => {
  const c = __qb([{ name: 'Strong Hero', levels: 5 }], 'EN3');
  c.attrs[0] = Math.max(c.attrs[0], 14);
  c.talents = [{ name: 'Melee Smash' }, { name: 'Improved Melee Smash' }, { name: 'Advanced Melee Smash' }];
  const dmg = () => ((buildTalentBonuses(c)['meleeDamage']) || []).reduce((s, r) => s + (r.value || 0), 0);
  const full = dmg() === 3;
  const saved = c.talents;
  c.talents = saved.filter(t => t.name !== 'Melee Smash');       // remove the base → all sleep (1d8+3)
  const baseGone = dmg() === 0;
  c.talents = saved.filter(t => t.name !== 'Improved Melee Smash'); // remove the middle → base stands (1d8+4)
  const midGone = dmg() === 1;
  c.talents = saved;
  const back = dmg() === 3;
  // Adam's R3 floor: effective STR below the Strong Hero's entry 13 → the tree sleeps
  c.attrDmg = [c.attrs[0] - 12, 0, 0, 0, 0, 0];
  const floored = dmg() === 0;
  c.attrDmg = [0, 0, 0, 0, 0, 0];
  const wakes = dmg() === 3;
  return (full && baseGone && midGone && back && floored && wakes)
    || { full, baseGone, midGone, back, floored, wakes };
});

await t('EN4. CE-3 + CE-4: the Rogue Bonus Feat counts — in BOTH calculators, only while its milestone is earned', () => {
  const c = __qb([{ name: 'Rogue', levels: 10 }], 'EN4');
  const b0 = getFeatBudget(c).total, k0 = getFeatSlotBreakdown(c).totalCapacity;
  c.classChoices = Object.assign({}, c.classChoices, { 'rog_sa_10': 'Bonus Feat' });
  const b1 = getFeatBudget(c).total, k1 = getFeatSlotBreakdown(c).totalCapacity;
  const counted = b1 === b0 + 1 && k1 === k0 + 1;              // both moved, in step
  c.classes.find(e => e.name === 'Rogue').level = 9;           // the milestone leaves
  const b2 = getFeatBudget(c), k2 = getFeatSlotBreakdown(c);
  const quiet = !b2.sources.some(s => /Bonus Feat/.test(s.label)) && !k2.classBonus.some(s => /Bonus Feat/.test(s.featureName));
  c.classes.find(e => e.name === 'Rogue').level = 10;
  const returns = getFeatBudget(c).total === b1;
  // the prestige menu picks ride the same list (Astra's Archmage case)
  c.classes.push({ name: 'Archmage', tier: 'prestige', level: 1 });
  c.classChoices['arc_ha_1'] = 'Arcane Mastery (bonus Magic feat) — 0 PP';
  const b3 = getFeatBudget(c).total, k3 = getFeatSlotBreakdown(c).totalCapacity;
  const prestige = b3 === b1 + 1 && k3 === k1 + 1;
  return (counted && quiet && returns && prestige) || { counted, quiet, returns, prestige, b0, b1, k0, k1, b3, k3 };
});

await t('EN5. CE-5: a legal talent-for-feat exchange records NO violation and both budgets agree', async () => {
  const c = __qb([{ name: 'Strong Hero', levels: 6 }], 'EN5');
  // the Super-Hero levels ride directly on the record (its 20-MP entry gate
  // is out of this row's scope — the flex math reads the class array)
  c.classes.push({ name: 'Super-Hero', tier: 'advanced', level: 2 });
  c.totalLvl = 8;
  c.heroesGiftChoice = 'feat';
  c.attrs[0] = Math.max(c.attrs[0], 14);
  c.talents = [{ name: 'Melee Smash' }, { name: 'Improved Melee Smash' }, { name: 'Advanced Melee Smash' }];
  save();
  const tb = getTalentBudget(c);
  if (!(tb.remaining <= 0 && tb.flexMax > tb.flexUsed)) return { note: 'fixture not at capacity', tb };
  const fb0 = getFeatBudget(c).total, kb0 = getFeatSlotBreakdown(c).totalCapacity;
  const exBefore = (c.gmExceptions || []).length;
  __confirms.length = 0;                                        // default-true confirms the exchange
  await addTalentFromBrowser('Ignore Hardness');
  const added = (c.talents || []).some(t => t.name === 'Ignore Hardness');
  const noViolation = (c.gmExceptions || []).length === exBefore;
  const fb1 = getFeatBudget(c).total, kb1 = getFeatSlotBreakdown(c).totalCapacity;
  const bothPaid = fb1 === fb0 - 1 && kb1 === kb0 - 1;          // the conversion costs ONE bonus-feat slot in BOTH views
  return (added && noViolation && bothPaid) || { added, noViolation, bothPaid, fb0, fb1, kb0, kb1, ex: c.gmExceptions };
});

await t('EN6. CE-6: the capacity door fires BEFORE the commit — declined leaves nothing, approved logs one exception', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'EN6');
  c.race = 'Human'; save();
  const cap = getFeatBudget(c).remaining;
  const fill = ['Alertness', 'Iron Will', 'Great Fortitude', 'Lightning Reflexes', 'Improved Initiative', 'Toughness', 'Endurance'];
  let i = 0;
  for (; i < fill.length && getFeatBudget(c).remaining > 0; i++) { __confirms.length = 0; await addFeatToChar(fill[i]); }
  const atCap = getFeatBudget(c).remaining === 0 && cap > 0;
  const n0 = (c.feats || []).length, ex0 = (c.gmExceptions || []).length;
  __confirms.length = 0; __confirms.push(false);                // decline the door
  await addFeatToChar(fill[i]);
  const declined = (c.feats || []).length === n0 && (c.gmExceptions || []).length === ex0;
  __confirms.length = 0;                                        // approve
  await addFeatToChar(fill[i]);
  const approved = (c.feats || []).length === n0 + 1 && (c.gmExceptions || []).some(e => /over budget/.test(e.target));
  return (atCap && declined && approved) || { atCap, declined, approved, cap, picked: (c.feats || []).length, i };
});

// ========== §308 — THE KEY-SCORE LAW (batch 4: PD-4/PD-5; HH pp.95/110, GMG p.163) ==========
await t('EN7. PD-4: the governing score gates the castable tier — Sorcerer and Psion at 18 meet the door', async () => {
  const c = __qb([{ name: 'Sorcerer', levels: 20 }], 'EN7');
  c.attrs[5] = 18;                                             // CHA 18: ninth level needs 19
  c.powers = [{ name: 'Astral Projection', pool: 'arcane' }];
  save();
  const cap18 = getCasterPoolsInfo(c).arcane.maxPowerLvl === 8;
  const pp0 = getPoolPPState(c, 'arcane').current;
  __confirms.length = 0; __confirms.push(false);               // decline the door
  await castPowerAt(0);
  const refusedFree = getPoolPPState(c, 'arcane').current === pp0;   // a refused action consumes nothing
  __confirms.length = 0;                                        // approve
  await castPowerAt(0);
  const doorLogged = getPoolPPState(c, 'arcane').current < pp0 && (c.gmExceptions || []).some(e => /Astral/.test(e.target));
  c.attrs[5] = 19; save();
  const cap19 = getCasterPoolsInfo(c).arcane.maxPowerLvl === 9;      // at 19 the ninth opens, no door
  // the Psion face of the same law
  const p = __qb([{ name: 'Psion', levels: 20 }], 'EN7p');
  p.attrs[3] = 18;
  p.powers = [{ name: 'Affinity Field', pool: 'psionic' }];
  save();
  const psiCap = getCasterPoolsInfo(p).psionic.maxPowerLvl === 8;
  return (cap18 && refusedFree && doorLogged && cap19 && psiCap)
    || { cap18, refusedFree, doorLogged, cap19, psiCap };
});

await t('EN8. PD-4: the prepared paths — the picker clamps at the key score and a held instance meets the door', async () => {
  const c = __qb([{ name: 'Wizard', levels: 20 }], 'EN8');
  c.attrs[3] = 19;                                             // INT 19: ninth level legal
  c.powers = [{ name: 'Astral Projection', pool: 'arcane' }, { name: 'Light', pool: 'arcane' }];
  save();
  const stats = computeCasterStats(c);
  const ctr = stats.arcane.contributors.find(x => x.class === 'Wizard');
  const key = 'Wizard:' + ctr.level;
  const at19 = prepEligibleFor(c, { poolName: 'arcane', ctrKey: key, ctr, budget: 99 }).some(e => e.lvl === 9);
  // the preparation was made at 19 — then INT falls to 18 (Astra's case)
  c.preparedSlots = { arcane: { [key]: [{ name: 'Astral Projection', dispName: 'Astral Projection', lvl: 9, baseLvl: 9, qty: 1, cast: 0, cost: 17, free: false, metas: [] }] } };
  c.attrs[3] = 18; save();
  const stats18 = computeCasterStats(c);
  const ctr18 = stats18.arcane.contributors.find(x => x.class === 'Wizard');
  const at18 = !prepEligibleFor(c, { poolName: 'arcane', ctrKey: key, ctr: ctr18, budget: 99 }).some(e => e.lvl === 9);
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'arcane', ctrKey: key, ctr: ctr18, budget: 99 });
  const rec = c.preparedSlots.arcane[key][0];
  __confirms.length = 0; __confirms.push(false);               // decline: the instance KEEPS
  await castPreparedAt(0, 0);
  const held = rec.cast === 0 && rec.qty === 1;
  __confirms.length = 0;                                        // approve: released once, logged
  await castPreparedAt(0, 0);
  const released = rec.cast === 1;
  return (at19 && at18 && held && released) || { at19, at18, held, released, cast: rec.cast };
});

await t('EN9. PD-5 + R7: a Headband qualifies while worn and re-gates when it leaves — knowledge and preps survive', async () => {
  const c = __qb([{ name: 'Wizard', levels: 20 }], 'EN9');
  c.attrs[3] = 15;
  c.items.push({ id: 'hb9', catalogue: 'magic', ref: 'Headband of Intellect', tier: 4, slot: 'head', equipped: true });
  c.powers = [{ name: 'Astral Projection', pool: 'arcane' }];
  save();
  const worn = getCasterPoolsInfo(c).arcane.maxPowerLvl === 9;       // 15 + 4 = 19: the ninth opens
  const stats = computeCasterStats(c);
  const ctr = stats.arcane.contributors.find(x => x.class === 'Wizard');
  const key = 'Wizard:' + ctr.level;
  c.preparedSlots = { arcane: { [key]: [{ name: 'Astral Projection', dispName: 'Astral Projection', lvl: 9, baseLvl: 9, qty: 1, cast: 0, cost: 17, free: false, metas: [] }] } };
  c.items.find(x => x.id === 'hb9').equipped = false;                // the item leaves
  const removed = getCasterPoolsInfo(c).arcane.maxPowerLvl === 8;    // the gate returns to 18... no: bare 15 → 5
  const bare = getCasterPoolsInfo(c).arcane.maxPowerLvl === 5;       // 15 − 10 = 5 (the honest gate)
  const rec = c.preparedSlots.arcane[key][0];
  const stats15 = computeCasterStats(c);
  const ctr15 = stats15.arcane.contributors.find(x => x.class === 'Wizard');
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'arcane', ctrKey: key, ctr: ctr15, budget: 99 });
  __confirms.length = 0; __confirms.push(false);
  await castPreparedAt(0, 0);
  const prepSurvives = rec.cast === 0 && (c.powers || []).length === 1;   // refused: nothing consumed, knowledge kept
  c.items.find(x => x.id === 'hb9').equipped = true;                 // the contingency returns
  const stats19 = computeCasterStats(c);
  const ctr19 = stats19.arcane.contributors.find(x => x.class === 'Wizard');
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'arcane', ctrKey: key, ctr: ctr19, budget: 99 });
  __confirms.length = 0;
  await castPreparedAt(0, 0);
  const releasesOnce = rec.cast === 1;                               // no door at 19, no free refill
  return (worn && bare && prepSurvives && releasesOnce) || { worn, bare, removed, prepSurvives, releasesOnce };
});

// ========== §309 — THE ADVANCEMENT GATES (batch 5: PD-7/PD-8 + CE-8; Adam's R6) ==========
await t('EN10. PD-7: advancing an existing class re-checks its CONTINUING requirements — warned and recorded', async () => {
  const c = __qb([{ name: 'Rogue', levels: 6 }], 'EN10');
  c.classes.push({ name: 'Infiltrator', tier: 'advanced', level: 1 });
  c.totalLvl = 7;
  c.skills = Object.assign({}, c.skills, { Hide: 5, 'Move Silently': 6, Disguise: 6 });   // Hide fell below the 6-rank requirement
  c.feats = (c.feats || []).concat([{ name: 'Stealthy' }]);   // the rest of Infiltrator's slate stays met
  save();
  _pendingLevelUp = {
    char: c,
    options: [{ kind: 'advance', idx: 1, label: 'Infiltrator (Lvl 1→2)', classRef: c.classes.find(e => e.name === 'Infiltrator') }],
    choice: null, newClassTier: 'basic', newClassName: null, careerPathException: false,
    hpRoll: 3, hpDieSize: 8,
  };
  _pendingLevelUp.choice = _pendingLevelUp.options[0];
  lvlupRenderClassChoice();
  const warned = Array.isArray(_pendingLevelUp.advancePrereqMiss) && _pendingLevelUp.advancePrereqMiss.some(m => /Hide/.test(m));
  const bodyWarns = /Continuing requirement unmet/.test(document.getElementById('lvlup-body').innerHTML);
  // restore the ranks: the warning clears — the requirement, not the class, was the problem
  c.skills.Hide = 6;
  lvlupRenderClassChoice();
  const clears = !_pendingLevelUp.advancePrereqMiss;
  // drop again and COMMIT through the warning: one scoped exception records
  c.skills.Hide = 5;
  lvlupRenderClassChoice();
  const ex0 = (c.gmExceptions || []).length;
  __confirms.length = 0;
  lvlupCommit(true);
  const inf = c.classes.find(e => e.name === 'Infiltrator');
  const advanced = inf.level === 2;
  const recorded = (c.gmExceptions || []).some(e => /Continuing Prereq.*Infiltrator/.test(e.target));
  return (warned && bodyWarns && clears && advanced && recorded)
    || { warned, bodyWarns, clears, advanced, recorded, miss: _pendingLevelUp && _pendingLevelUp.advancePrereqMiss, ex0 };
});

await t('EN11. CE-8: a stored class choice quiets when its milestone leaves and returns with it', () => {
  const c = __qb([{ name: 'Rogue', levels: 10 }], 'EN11');
  c.classChoices = Object.assign({}, c.classChoices, { 'rog_sa_10': 'Defensive Roll' });
  const at10 = classChoiceEarned(c, 'rog_sa_10') === true;
  c.classes.find(e => e.name === 'Rogue').level = 9;
  const at9 = classChoiceEarned(c, 'rog_sa_10') === false;     // the selector's level left — the counter must not accept a use
  const kept = c.classChoices['rog_sa_10'] === 'Defensive Roll';  // never deleted
  c.classes.find(e => e.name === 'Rogue').level = 10;
  const back = classChoiceEarned(c, 'rog_sa_10') === true;     // recovery wakes it once, no fresh pick owed
  const unknownKey = classChoiceEarned(c, 'zz_unknown_3') === true;  // unmapped keys never gate (no guessing)
  return (at10 && at9 && kept && back && unknownKey) || { at10, at9, kept, back, unknownKey };
});

// ========== §310 — CONDUCT (batch 6: PD-9 + CE-9; Adam's R4/R8) ==========
await t('EN12. PD-9: the Ex-Paladin — detected at commit, everything printed withdraws, only Atonement restores', async () => {
  const c = __qb([{ name: 'Paladin', levels: 10 }], 'EN12');
  c.align = 'Lawful Good'; c.attrs[4] = 16; c.attrs[5] = 16; save();
  const before = getCasterPoolsInfo(c).divine;
  const castsBefore = before && before.maxPowerLvl > 0;
  const fearBefore = !!computeResistances(c).immune['fear'];
  // the alignment betrayal, through the real editor
  editCurrentChar();
  document.getElementById('c-align').value = 'Chaotic Evil';
  __confirms.length = 0;                                        // default-true: warn accepted, crossing etc.
  await saveCharacter();
  const c2 = chars.find(x => x.id === curId);
  const marked = !!(c2.exClass && c2.exClass['Paladin']);
  const blocked = getCasterPoolsInfo(c2).divine.maxPowerLvl === -1;
  const fearGone = !computeResistances(c2).immune['fear'];
  // restoring the field alone restores NOTHING (the independent cause)
  editCurrentChar();
  document.getElementById('c-align').value = 'Lawful Good';
  __confirms.length = 0;
  await saveCharacter();
  const c3 = chars.find(x => x.id === curId);
  const stillEx = !!(c3.exClass && c3.exClass['Paladin']) && getCasterPoolsInfo(c3).divine.maxPowerLvl === -1;
  // the GM's Atonement: clearing the Conduct entry restores the class
  const idx = (c3.gmExceptions || []).findIndex(e => e.target === 'Conduct (Ex-Paladin)');
  __confirms.length = 0;
  await clearGMException(idx);
  const restored = !(c3.exClass && c3.exClass['Paladin']) && getCasterPoolsInfo(c3).divine.maxPowerLvl > 0;
  return (castsBefore && fearBefore && marked && blocked && fearGone && stillEx && restored)
    || { castsBefore, fearBefore, marked, blocked, fearGone, stillEx, restored, idx };
});

await t('EN13. CE-9: the Druid\'s No-Metal law — warn at equip, casting sleeps, removal alone clears nothing', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN13');
  c.druidOption = true; c.attrs[4] = 19; save();
  const before = getCasterPoolsInfo(c).divine.maxPowerLvl > 0;
  // a legal kit never warns or flags (R4: leather; Adamantine on a metal design)
  c.items.push({ id: 'dl1', catalogue: 'armor', ref: 'Leather', slot: 'armor', equipped: false, gadgets: [] });
  toggleItemEquipped('dl1');
  const leatherFine = (c.items.find(x => x.id === 'dl1').equipped === true) && !c.druidAtonement;
  toggleItemEquipped('dl1');
  c.items.push({ id: 'da1', catalogue: 'armor', ref: 'Chainmail', slot: 'armor', equipped: false, gadgets: [], alloy: 'Adamantine' });
  toggleItemEquipped('da1');
  const adamantineFine = (c.items.find(x => x.id === 'da1').equipped === true) && !c.druidAtonement;
  toggleItemEquipped('da1');
  // the violation: steel Chainmail, warned, committed
  c.items.push({ id: 'dm1', catalogue: 'armor', ref: 'Chainmail', slot: 'armor', equipped: false, gadgets: [] });
  __confirms.length = 0;                                        // accept the warning
  toggleItemEquipped('dm1');
  const violated = (c.items.find(x => x.id === 'dm1').equipped === true) && !!c.druidAtonement;
  const sleeps = getCasterPoolsInfo(c).divine.maxPowerLvl === -1;
  // a held preparation refuses WITHOUT being consumed
  const stats = computeCasterStats(c);
  const ctr = stats.divine.contributors.find(x => x.class === 'Cleric');
  const key = 'Cleric:' + ctr.level;
  c.preparedSlots = { divine: { [key]: [{ name: 'Alarm', dispName: 'Alarm', lvl: 1, baseLvl: 1, qty: 1, cast: 0, cost: 1, free: false, metas: [] }] } };
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: key, ctr, budget: 99 });
  __confirms.length = 0; __confirms.push(false);                // decline the over-ceiling door
  await castPreparedAt(0, 0);
  const prepKept = c.preparedSlots.divine[key][0].cast === 0;
  // removal alone clears NOTHING (the independent cause)
  toggleItemEquipped('dm1');
  const stillOwed = !!c.druidAtonement && getCasterPoolsInfo(c).divine.maxPowerLvl === -1;
  // the GM's Atonement clears it; casting returns
  const idx = (c.gmExceptions || []).findIndex(e => e.target === 'Conduct (Druid Atonement)');
  __confirms.length = 0;
  await clearGMException(idx);
  const restored = !c.druidAtonement && getCasterPoolsInfo(c).divine.maxPowerLvl > 0;
  return (before && leatherFine && adamantineFine && violated && sleeps && prepKept && stillOwed && restored)
    || { before, leatherFine, adamantineFine, violated, sleeps, prepKept, stillOwed, restored, idx };
});

// ========== §311 — THE VERIFICATION RESIDUALS (PD-13–PD-18) ==========
await t('EN14. PD-13: imported over-cap CROSS-CLASS ranks cannot qualify Marketeer — per-skill caps at entry', () => {
  const classes = [{ name: 'Rogue', tier: 'basic', level: 2 }];
  // Business is cross-class for a bare Rogue: cap 3 at level 2 — stored 6 counts as 3
  const r = checkClassPrereqsFromArray('Marketeer', classes,
    { 'Bluff': 6, 'Diplomacy': 6, 'Gather Information': 6, 'Knowledge (Business)': 6 }, [], SIX_ALL5());
  const refused = r.met === false && (r.missing || []).some(m => /Business/.test(m));
  const classRowsOk = !(r.missing || []).some(m => /Bluff|Diplomacy|Gather/.test(m));   // class skills at 6 = legal (full cap 6)
  // at Rogue 8 the half-cap reaches 6 — the same stored record qualifies on skills
  const r8 = checkClassPrereqsFromArray('Marketeer', [{ name: 'Rogue', tier: 'basic', level: 8 }],
    { 'Bluff': 6, 'Diplomacy': 6, 'Gather Information': 6, 'Knowledge (Business)': 6 }, [], SIX_ALL5());
  const laterOk = !(r8.missing || []).some(m => /Business/.test(m));
  return (refused && classRowsOk && laterOk) || { refused, classRowsOk, laterOk, missing: r.missing };
});

await t('EN15. PD-14: an AS 0 visitor cannot qualify for Eldritch Knight — the evaluator reads the effective realm', () => {
  const c = __qb([{ name: 'Wizard', levels: 7 }], 'EN15');
  c.attrs[3] = 14;
  c.feats = (c.feats || []).concat([{ name: 'Martial Weapon Proficiency', param: 'Longsword' }, { name: 'Combat Casting' }]);
  save();
  const ctx = { attrs: c.attrs, allegiance: '', align: c.align || '', char: c };
  const feats = c.feats.map(f => f.name);
  const home = checkClassPrereqsFromArray('Eldritch Knight', c.classes, c.skills || {}, feats, c.sixLevels, ctx);
  const homeOk = !(home.missing || []).some(m => /cast/i.test(m));
  c.realmOverlay = { axes: { arcane: 0 } };
  const away = checkClassPrereqsFromArray('Eldritch Knight', c.classes, c.skills || {}, feats, c.sixLevels, ctx);
  const awayRefused = away.met === false && (away.missing || []).some(m => /cast|Arcane/i.test(m));
  c.realmOverlay = { axes: { arcane: 1 } };
  const at1 = checkClassPrereqsFromArray('Eldritch Knight', c.classes, c.skills || {}, feats, c.sixLevels, ctx);
  const at1Ok = !(at1.missing || []).some(m => /cast/i.test(m));   // ceiling 5 ≥ 3rd: capability stands at AS 1
  delete c.realmOverlay;
  return (homeOk && awayRefused && at1Ok) || { homeOk, awayRefused, at1Ok, awayMissing: away.missing };
});

await t('EN16. PD-18: conduct blocks tier ZERO and survives the Prestige advancer — with the honest cause', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN16');
  c.druidOption = true; c.attrs[4] = 19;
  c.druidAtonement = { cause: 'Chainmail', at: 'today' };
  save();
  const blocked = getCasterPoolsInfo(c).divine.maxPowerLvl === -1;   // below tier 0 — the cantrip door closes too
  const cause = /Atonement/i.test(getCasterPoolsInfo(c).divine.conductBlocked || '');
  const stats = computeCasterStats(c);
  const ctr = stats.divine.contributors.find(x => x.class === 'Cleric');
  const key = 'Cleric:' + ctr.level;
  const noPrep = prepEligibleFor(c, { poolName: 'divine', ctrKey: key, ctr, budget: 99 }).length === 0;
  // a held tier-0 instance meets the door; declining keeps it
  c.preparedSlots = { divine: { [key]: [{ name: 'Create Water', dispName: 'Create Water', lvl: 0, baseLvl: 0, qty: 1, cast: 0, cost: 1, free: false, metas: [] }] } };
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: key, ctr, budget: 99 });
  __confirms.length = 0; __confirms.push(false);
  await castPreparedAt(0, 0);
  const cantripHeld = c.preparedSlots.divine[key][0].cast === 0;
  // the Prestige advancer must not launder the block (her Theurge fixture)
  c.classes.push({ name: 'Mystic Theurge', tier: 'prestige', level: 2 });
  c.totalLvl = 11;
  const stillBlocked = getCasterPoolsInfo(c).divine.maxPowerLvl === -1;
  // Atonement adjudicated → the full ceiling returns through the advancer
  delete c.druidAtonement;
  const restored = getCasterPoolsInfo(c).divine.maxPowerLvl > 0;
  return (blocked && cause && noPrep && cantripHeld && stillBlocked && restored)
    || { blocked, cause, noPrep, cantripHeld, stillBlocked, restored, mpl: getCasterPoolsInfo(c).divine.maxPowerLvl };
});

await t('EN17. PD-16/17: the Gear picker\'s automatic placement meets the conduct gate — and the weapon substance is read', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN17');
  c.druidOption = true; save();
  // auto-equip of steel Chainmail: declined = carried, no violation
  __confirms.length = 0; __confirms.push(false);
  await addItemToChar('armor', 'Chainmail', 'armor', { skipPurchase: true });
  const cm = c.items.filter(x => x.ref === 'Chainmail').pop();
  const declinedCarried = cm && cm.equipped === false && !c.druidAtonement;
  // the Duralloy Morningstar (substance, not alloy): the gate fires on auto-equip
  // (queue: true = the TS6-in-TS5 out-of-era door; false = decline the conduct gate)
  __confirms.length = 0; __confirms.push(true, false);
  await addItemToChar('weapon', 'Morningstar', 'main_hand', { skipPurchase: true, substance: 'Duralloy' });
  const ls = c.items.filter(x => x.ref === 'Morningstar').pop();
  const duralloyGated = ls && ls.equipped === false && !c.druidAtonement;
  // the Adamantine Longsword is a legal control (R4: actual material governs)
  __confirms.length = 0;
  await addItemToChar('weapon', 'Morningstar', 'off_hand', { skipPurchase: true, substance: 'Adamantine' });
  const la = c.items.filter(x => x.ref === 'Morningstar').pop();
  const adamantineFine = la && la.equipped === true && !c.druidAtonement;
  // proceeding through the gate records the violation ONCE
  __confirms.length = 0;
  toggleItemEquipped(cm.id);
  const violatedOnce = cm.equipped === true && !!c.druidAtonement
    && (c.gmExceptions || []).filter(e => e.target === 'Conduct (Druid Atonement)').length === 1;
  return (declinedCarried && duralloyGated && adamantineFine && violatedOnce)
    || { declinedCarried, duralloyGated, adamantineFine, violatedOnce };
});

await t('EN18. PD-15: Second Wind spends nothing while dormant — the action path asks the operational question', () => {
  const c = __qb([{ name: 'Tough Hero', levels: 5 }], 'EN18');
  c.attrs[2] = 14; c.ap = 7;
  c.talents = [{ name: 'Second Wind' }];
  save();
  c.attrDmg = [0, 0, 2, 0, 0, 0];                              // effective CON 12 — the Tough floor fails
  spendTalentAP('Second Wind', 1);
  const refused = c.ap === 7;
  c.attrDmg = [0, 0, 0, 0, 0, 0];                              // recovery: one legal activation, one AP
  spendTalentAP('Second Wind', 1);
  const spends = c.ap === 6;
  return (refused && spends) || { refused, spends, ap: c.ap };
});

// ========== §311b — THE FIELD IMPLEMENTS (Adam's gavel, 12-18) ==========
await t('EN19. the implement exemption: four bladed designs, TS 0–1 at most — the foundry gets no dispensation', () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN19');
  c.druidOption = true;
  const offends = (it) => druidProhibitedEquipped({ items: [Object.assign({ equipped: true, catalogue: 'weapon', gadgets: [] }, it)] });
  const steelSickle = !offends({ ref: 'Sickle' });                                   // the ordinary make: exempt as printed
  const steelNamed = !offends({ ref: 'Scythe', substance: 'Steel' });                // TS 1: within the exemption
  const duralloySickle = !!offends({ ref: 'Sickle', substance: 'Duralloy' });        // the advanced alloy exceeds it
  const plainStaff = !offends({ ref: 'Quarterstaff' });                              // unmarked wood: the material test passes
  const duralloyStaff = !!offends({ ref: 'Quarterstaff', substance: 'Duralloy' });   // the 5c ruling, uniform
  const adamantineDagger = !offends({ ref: 'Dagger', substance: 'Adamantine' });     // TS 1 natural: doubly legal
  const steelLongsword = !!offends({ ref: 'Longsword', substance: 'Steel' });        // metal outside the implement list
  return (steelSickle && steelNamed && duralloySickle && plainStaff && duralloyStaff && adamantineDagger && steelLongsword)
    || { steelSickle, steelNamed, duralloySickle, plainStaff, duralloyStaff, adamantineDagger, steelLongsword };
});

// ========== §312 — THE OWNER'S STANDING + THE MATERIAL CHART (PD-19/20/21) ==========
await t('EN20. PD-19/20: a healthy Ranger never authorizes the suspended Cleric — the owner is judged at commitment', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN20');
  c.druidOption = true; c.attrs[4] = 19;
  c.classes.push({ name: 'Ranger', tier: 'basic', level: 8 });
  c.totalLvl = 17;
  c.druidAtonement = { cause: 'Chainmail', at: 'today' };
  save();
  const stats = computeCasterStats(c);
  const clr = stats.divine.contributors.find(x => x.class === 'Cleric');
  const rgr = stats.divine.contributors.find(x => x.class === 'Ranger');
  if (!clr || !rgr) return { note: 'fixture: contributors missing', have: stats.divine.contributors.map(x => x.class) };
  const poolShared = getCasterPoolsInfo(c).divine.maxPowerLvl > 0;   // the Ranger keeps the pool alive
  const clrKey = 'Cleric:' + clr.level, rgrKey = 'Ranger:' + rgr.level;
  c.preparedSlots = { divine: {
    [clrKey]: [{ name: 'Create Water', dispName: 'Create Water', lvl: 0, baseLvl: 0, qty: 1, cast: 0, cost: 1, free: false, metas: [] },
               { name: 'Entangle', dispName: 'Entangle', lvl: 1, baseLvl: 1, qty: 1, cast: 0, cost: 1, free: false, metas: [] }],
    [rgrKey]: [{ name: 'Entangle', dispName: 'Entangle', lvl: 1, baseLvl: 1, qty: 1, cast: 0, cost: 1, free: false, metas: [] }],
  } };
  // the suspended Cleric's tier-0 release meets the conduct door; declined keeps
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: clrKey, ctr: clr, budget: 99 });
  __confirms.length = 0; __confirms.push(false);
  await castPreparedAt(0, 0);
  const clericHeld = c.preparedSlots.divine[clrKey][0].cast === 0;
  // the Cleric's CONVERSION meets the same door; declined keeps the source
  __confirms.length = 0; __confirms.push(false);
  await convertPreparedAt(0, 1);
  const convHeld = c.preparedSlots.divine[clrKey][1].cast === 0;
  // the healthy Ranger's own instance releases freely
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: rgrKey, ctr: rgr, budget: 99 });
  __confirms.length = 0;
  await castPreparedAt(0, 0);
  const rangerFree = c.preparedSlots.divine[rgrKey][0].cast === 1;
  // approving ONE Cleric exception consumes exactly one, logged with the owner
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: clrKey, ctr: clr, budget: 99 });
  __confirms.length = 0;
  await castPreparedAt(0, 0);
  const approvedOnce = c.preparedSlots.divine[clrKey][0].cast === 1
    && (c.gmExceptions || []).some(e => /Create Water/.test(e.target) && (e.missing || []).join(' ').includes("Cleric"));
  const atonementStands = !!c.druidAtonement;
  // a spent source can never double-convert (the stale chooser)
  c.preparedSlots.divine[clrKey][1].cast = 1;
  __confirms.length = 0;
  await convertPreparedAt(0, 1);
  const noDouble = c.preparedSlots.divine[clrKey][1].cast === 1;
  return (poolShared && clericHeld && convHeld && rangerFree && approvedOnce && atonementStands && noDouble)
    || { poolShared, clericHeld, convHeld, rangerFree, approvedOnce, atonementStands, noDouble };
});

await t('EN21. PD-21: Lead is a metal, TS 2+ is engineered by definition, and only the chart speaks', () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN21');
  c.druidOption = true;
  const offends = (it) => druidProhibitedEquipped({ items: [Object.assign({ equipped: true, catalogue: 'weapon', gadgets: [] }, it)] });
  const leadSword = !!offends({ ref: 'Longsword', substance: 'Lead' });           // the escaped TS 1 metal
  const leadSickle = !offends({ ref: 'Sickle', substance: 'Lead' });              // within the implement window (TS 0–1)
  const engineered = ['Duraplastic', 'Resilium', 'Crystal Carbon', 'Nanofluidic']
    .every(s => { const v = druidSubstanceVerdict(s); return v.v === 'prohibited' && /TS \d+ engineered/.test(v.why || ''); });
  const adamantine = druidSubstanceVerdict('Adamantine').v === 'legal';           // the natural gemstone, distinct from Adamantium
  const adamantium = druidSubstanceVerdict('Adamantium').v === 'prohibited';
  const unknownGM = druidSubstanceVerdict('Mysterium').v === 'unknown';           // off-chart: GM territory, never guessed
  const steelSickleStill = !offends({ ref: 'Sickle', substance: 'Steel' });       // the ruled exemption stands
  const duralloySickleStill = !!offends({ ref: 'Sickle', substance: 'Duralloy' });
  return (leadSword && leadSickle && engineered && adamantine && adamantium && unknownGM && steelSickleStill && duralloySickleStill)
    || { leadSword, leadSickle, engineered, adamantine, adamantium, unknownGM, steelSickleStill, duralloySickleStill };
});

// ========== §316 — the spell-commitment pass (PD-22/23/24; batch B) ==========
await t('EN22. PD-23: two releases against one instance = one effect — the commitment reserves exactly one', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN22');
  c.attrs[4] = 19; save();
  const stats = computeCasterStats(c);
  const ctr = stats.divine.contributors.find(x => x.class === 'Cleric');
  const key = 'Cleric:' + ctr.level;
  c.preparedSlots = { divine: { [key]: [{ name: 'Alarm', dispName: 'Alarm', lvl: 1, baseLvl: 1, qty: 1, cast: 0, cost: 1, free: false, metas: [] }] } };
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: key, ctr, budget: 99 });
  __confirms.length = 0;
  await Promise.all([castPreparedAt(0, 0), castPreparedAt(0, 0)]);   // the concurrent pair
  const once = c.preparedSlots.divine[key][0].cast === 1;            // 1 of 1, never 2 of 1
  return once || { cast: c.preparedSlots.divine[key][0].cast };
});

await t('EN23. PD-22: a realm change while the chooser is open HARD-refuses at commitment — no door at scale 0', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN23');
  c.druidOption = true; c.attrs[4] = 19; save();
  const stats = computeCasterStats(c);
  const ctr = stats.divine.contributors.find(x => x.class === 'Cleric');
  const key = 'Cleric:' + ctr.level;
  c.preparedSlots = { divine: { [key]: [{ name: 'Entangle', dispName: 'Entangle', lvl: 1, baseLvl: 1, qty: 1, cast: 0, cost: 1, free: false, metas: [] }] } };
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: key, ctr, budget: 99 });
  const _origModal = window.openChoiceModal;
  window.openChoiceModal = (title, opts, cb) => {                    // the realm flips WHILE choosing
    c.realmOverlay = { axes: { divine: 0 } };
    cb(opts && opts.length ? opts[0] : null);
  };
  __confirms.length = 0;                                             // any door offered would default-approve — none may open
  await convertPreparedAt(0, 0);
  window.openChoiceModal = _origModal;
  const held = c.preparedSlots.divine[key][0].cast === 0;            // refused, kept, unspent
  delete c.realmOverlay; save();
  return held || { cast: c.preparedSlots.divine[key][0].cast };
});

await t('EN24. PD-24: a duplicate contributor key authorizes NOTHING — the instance keeps for review', async () => {
  const c = __qb([{ name: 'Cleric', levels: 9 }], 'EN24');
  c.attrs[4] = 19; save();
  const stats = computeCasterStats(c);
  const ctr = stats.divine.contributors.find(x => x.class === 'Cleric');
  const key = 'Cleric:' + ctr.level;
  const single = liveCtrOf(c, 'divine', key) !== null;               // the sole owner still releases
  // inject the duplicate: a second Cleric entry at the same level
  c.classes.push({ name: 'Cleric', tier: 'basic', level: ctr.level });
  const dup = liveCtrOf(c, 'divine', key) === null;                  // two matches = none authorized
  c.preparedSlots = { divine: { [key]: [{ name: 'Alarm', dispName: 'Alarm', lvl: 1, baseLvl: 1, qty: 1, cast: 0, cost: 1, free: false, metas: [] }] } };
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'divine', ctrKey: key, ctr, budget: 99 });
  __confirms.length = 0;
  await castPreparedAt(0, 0);
  const held = c.preparedSlots.divine[key][0].cast === 0;            // preserved for review
  return (single && dup && held) || { single, dup, held };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
