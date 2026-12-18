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

const pass = results.filter(r => r.pass).length;
console.log(`\n${pass}/${results.length} checks passed${consoleErrors.length ? ` · console errors: ${consoleErrors.length}` : ' · 0 console errors'}`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 5).join('\n'));
await browser.close();
server.close();
process.exit(pass === results.length ? 0 : 1);
