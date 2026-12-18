// _probe_lifecycle.mjs — §302: THE CHARACTER LIFECYCLE, batch 1 (Astra's
// CL-1/2/3; Adam's review-gate gavels 2026-12-17). The core invariant, from
// her letter: TEN unchanged edit-saves must change NOTHING — attributes, HP
// history, and spent AP all survive; only genuine advancement refreshes.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8823, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8823/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof saveCharacter === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 320))); } catch (e) { mark(id, false, String(e).slice(0, 320)); } };

await page.evaluate(() => {
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.confirmModal = async () => true;
  window.__qb = (cls, lvl) => {
    const r = qdBespokeBuild({ steps: [{ name: cls, levels: lvl }], sixLevels: { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name: 'LC ' + cls, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r.char;
  };
  window.__editSaveUnchanged = async () => { editCurrentChar(); await saveCharacter(); return chars.find(x => x.id === curId); };
});

// ================= CL-1 — attributes stable under unchanged edits =================
await t('LC1. five classes × three unchanged saves: every attribute identical (Psion/Warmind included)', async () => {
  const out = {};
  for (const cls of ['Fighter', 'Wizard', 'Psion', 'Warmind', 'Tough Hero']) {
    let c = __qb(cls, 8);
    const a0 = c.attrs.slice();
    const baseOk = Array.isArray(c.attrsBase) && c.attrsBase.length === 6;
    for (let i = 0; i < 3; i++) c = await __editSaveUnchanged();
    out[cls] = { stable: JSON.stringify(c.attrs) === JSON.stringify(a0), baseOk };
    if (!out[cls].stable || !baseOk) return { cls, a0, now: c.attrs, baseOk };
  }
  return true;
});

// ================= CL-2 — HP history stable; wounds preserved =================
await t('LC2a. max HP identical across three unchanged saves; a 2-HP wound survives', async () => {
  let c = __qb('Fighter', 8);
  const m0 = c.maxHP;
  const rollsOk = Array.isArray(c.hpRolls) && c.hpRolls.length === 8;
  c.currentHP = c.maxHP - 2; save();
  for (let i = 0; i < 3; i++) c = await __editSaveUnchanged();
  return (rollsOk && c.maxHP === m0 && c.currentHP === m0 - 2) || { rollsOk, m0, max: c.maxHP, cur: c.currentHP };
});

await t('LC2b. a PRE-FIX Quickdraw record (no base, no rolls) reconciles once — totals preserved, no duplication', async () => {
  let c = __qb('Wizard', 8);
  // simulate the pre-fix record shape
  delete c.attrsBase; delete c.hpRolls; save();
  const a0 = c.attrs.slice(); const m0 = c.maxHP;
  for (let i = 0; i < 3; i++) c = await __editSaveUnchanged();
  const attrsOk = JSON.stringify(c.attrs) === JSON.stringify(a0);
  const hpOk = c.maxHP === m0;
  const healed = Array.isArray(c.hpRolls) && c.hpRolls.length === 8 && Array.isArray(c.attrsBase);
  return (attrsOk && hpOk && healed) || { attrsOk, hpOk, healed, a0, now: c.attrs, m0, max: c.maxHP };
});

await t('LC2c. a partial history (advanced-then-edited: one recorded roll) front-fills, never re-rolls', async () => {
  let c = __qb('Fighter', 8);
  const m0 = c.maxHP;
  const lastRoll = c.hpRolls[7];
  c.hpRolls = [lastRoll];   // her Fighter case: only the latest roll survived
  save();
  c = await __editSaveUnchanged();
  const tailKept = c.hpRolls.length === 8 && c.hpRolls[7] === lastRoll;
  return (tailKept && c.maxHP === m0) || { tailKept, m0, max: c.maxHP, rolls: c.hpRolls };
});

// ================= CL-3 — AP: creation context + no refill on edit =================
await t('LC3a. Quickdraw initial AP matches the engine WITH the CHA/Heroic context', async () => {
  const c = __qb('Fighter', 8);
  const expect = computeStatsFromClasses(c.classes, c.attrs[5], 3, 0).ap;
  return (c.apMax === expect && c.ap === expect) || { apMax: c.apMax, expect };
});

await t('LC3b. ordinary spending survives an unchanged edit; only genuine advancement refreshes', async () => {
  let c = __qb('Tough Hero', 8);
  const max0 = c.apMax;
  c.ap = Math.max(0, c.ap - 3); save();
  const spent = c.ap;
  c = await __editSaveUnchanged();
  const preserved = c.ap === spent && c.apMax === max0;
  // a cosmetic second edit cannot creep it back up
  c = await __editSaveUnchanged();
  const still = c.ap === spent;
  return (preserved && still) || { preserved, still, ap: c.ap, spent, apMax: c.apMax, max0 };
});

// ================= the §301 latent find =================
await t('LC4. an active realm overlay SURVIVES an unchanged edit-save (the merge-list latent)', async () => {
  let c = __qb('Fighter', 8);
  c.realmOverlay = { name: 'Nullheim', reason: 'probe', axes: { arcane: 0 }, since: 'now' };
  save();
  c = await __editSaveUnchanged();
  return (!!c.realmOverlay && c.realmOverlay.axes.arcane === 0) || { overlay: c.realmOverlay };
});

// ========== §302b — batch 2 (CL-4/5/6; the rulings: Adam w/ Claude 12-17/18) ==========
await t('LC5-CL4. worn CON = healable capacity while worn (supersedes v8.6.0 knowingly)', async () => {
  let c = __qb('Fighter', 7);
  const max0 = c.maxHP;
  c.currentHP = max0 - 7; save();   // a seven-point wound
  c.items.push({ id: 'am1', catalogue: 'magic', ref: 'Amulet of Health', tier: 4, slot: 'neck', equipped: true });
  save();
  const worn = c.maxHP === max0 + 14 && c.currentHP === max0 - 7 + 14;   // +2 mod × 7 levels, wound preserved
  c.currentHP -= 3; save();   // take 3 while worn
  c.items.find(x => x.id === 'am1').equipped = false; save();
  const removed = c.maxHP === max0 && c.currentHP === max0 - 10;   // 65/72 → … → 62/72 shape
  // suppression cycle: the capacity withdraws at scale 0 and returns ONCE
  c.items.find(x => x.id === 'am1').equipped = true; save();
  const reworn = c.maxHP === max0 + 14;
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } }; save();
  const suppressed = c.maxHP === max0;
  delete c.realmOverlay; save();
  const returned = c.maxHP === max0 + 14 && c.currentHP === max0 - 10 + 14;
  return (worn && removed && reworn && suppressed && returned) || { worn, removed, reworn, suppressed, returned, max0, max: c.maxHP, cur: c.currentHP };
});

await t('LC6-CL5. the CON-damage debit tracks the level — recovery returns the exact wound', async () => {
  let c = __qb('Fighter', 6);
  const max0 = c.maxHP;
  c.currentHP = max0 - 7; save();   // the original seven-point wound
  if (!Array.isArray(c.attrDmg)) c.attrDmg = [0, 0, 0, 0, 0, 0];
  c.attrDmg[2] = 2; save();         // CON 13→11: modifier −1 → debit 6 at level 6
  const debit6 = (max0 - c.maxHP) === 6;
  c.classes[0].level += 1; c.totalLvl += 1; c.hpRolls.push(6); c.maxHP += 6 + am(c.attrs[2]); c.currentHP += 6 + am(c.attrs[2]); save();
  const undamagedMax7 = max0 + 6 + am(c.attrs[2]);
  const debit7 = (undamagedMax7 - c.maxHP) === 7;   // the debit now prices at the NEW level
  c.attrDmg[2] = 0; save();         // full recovery
  const woundBack = (c.maxHP - c.currentHP) === 7;   // the original wound, exactly
  return (debit6 && debit7 && woundBack) || { debit6, debit7, woundBack, max0, max: c.maxHP, cur: c.currentHP };
});

await t('LC7-CL6. mid-day advancement keeps the day\'s spending (36/41 → 49/54 shape); rest restores', async () => {
  let c = __qb('Wizard', 7);
  const st0 = getPoolPPState(c, 'arcane');
  _drainPoolLedgers(c, 'arcane', 5); save();
  const spent = getPoolPPState(c, 'arcane');
  const statsBefore = computeCasterStats(c);
  c.classes[0].level += 1; c.totalLvl += 1;
  _migratePPOnAdvance(c, statsBefore); save();
  const after = getPoolPPState(c, 'arcane');
  const carried = after.max > st0.max && after.current === after.max - 5;
  restPP('arcane');
  const rested = getPoolPPState(c, 'arcane');
  const full = rested.current === rested.max && rested.max === after.max;
  return (spent.current === st0.max - 5 && carried && full) || { st0, spent, after, rested };
});

await t('LC8. the integration capstone: wounded Wizard, spent pool, CON item, into AS 0 and back', async () => {
  let c = __qb('Wizard', 7);
  c.powers = [{ name: 'Burning Hands', pool: 'arcane' }];
  c.items.push({ id: 'am2', catalogue: 'magic', ref: 'Amulet of Health', tier: 4, slot: 'neck', equipped: true });
  save();
  const maxWorn = c.maxHP;
  c.currentHP = maxWorn - 5; save();
  _drainPoolLedgers(c, 'arcane', 4); save();
  const ppSpent = getPoolPPState(c, 'arcane').current;
  c.realmOverlay = { name: 'AS0', axes: { arcane: 0, divine: 0 } }; save();
  const capWithdrawn = c.maxHP === maxWorn - 14;
  const ppBefore = getPoolPPState(c, 'arcane').current;
  await castPowerAt(0);   // suppressed: spends nothing
  const noSpend = getPoolPPState(c, 'arcane').current === ppBefore;
  // survive a JSON round-trip (save/transfer)
  const rt = JSON.parse(JSON.stringify(c));
  const kept = rt.powers.length === 1 && rt.items.some(i => i.id === 'am2') && !!rt.realmOverlay;
  delete c.realmOverlay; save();
  const back = c.maxHP === maxWorn && getPoolPPState(c, 'arcane').current === ppSpent;   // no free rest
  const woundHeld = (c.maxHP - c.currentHP) === 5 + 0;   // the wound rode through (capacity moved both ways)
  return (capWithdrawn && noSpend && kept && back && woundHeld) || { capWithdrawn, noSpend, kept, back, woundHeld };
});

const pass = results.filter(r => r.pass).length;
console.log(`\n${pass}/${results.length} checks passed${consoleErrors.length ? ` · console errors: ${consoleErrors.length}` : ' · 0 console errors'}`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 5).join('\n'));
await browser.close();
server.close();
process.exit(pass === results.length ? 0 : 1);
