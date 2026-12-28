// _probe_combat.mjs — §317: COMBAT INTEGRITY (batch C: Astra's COM-1/2/3/5/6/7/8
// from the 12-20 study log; the 12-28 sitting's rulings — a failed save never
// heals; AP renews at advancement; the print's disabled/dying/dead read).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8831, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8831/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof mdtThreshold === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 340))); } catch (e) { mark(id, false, String(e).slice(0, 340)); } };

await page.evaluate(() => {
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.__confirms = [];
  window.confirmModal = async () => (__confirms.length ? __confirms.shift() : true);
  window.confirm = () => (__confirms.length ? __confirms.shift() : true);
  window.__qb = (steps, name, six) => {
    const r = qdBespokeBuild({ steps, sixLevels: six || { arcane: 5, divine: 5, heroic: 3, mutation: 5, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r.char;
  };
  window.__setAdj = (v) => { const el = document.getElementById('tr-hp-adj'); el.value = String(v); };
});

// ================= COM-1 — the ledger books reality, never theory =================
await t('CM1. COM-1: CON recovery at the 1-HP floor returns EXACTLY what was taken — no inflation', () => {
  const c = __qb([{ name: 'Wizard', levels: 4 }], 'CM1');
  c.attrs[2] = 13; c.attrDmg = [0, 0, 0, 0, 0, 0];
  reconcileConHP(c); save();
  const m0 = c.maxHP, h0 = c.currentHP;
  adjustAttrDmg(2, 12);                                          // CON 13 → 1: −6 mod × 4 levels, the floor clips
  save();
  const floored = c.maxHP >= 1;
  adjustAttrDmg(2, -12);                                         // full recovery
  save();
  const exact = c.maxHP === m0 && c.currentHP <= m0;             // her 17→25 inflation is dead
  // the cycle is idempotent
  adjustAttrDmg(2, 12); save(); adjustAttrDmg(2, -12); save();
  const stable = c.maxHP === m0;
  // the no-floor control (her Fighter): 2 damage and back, exact
  const f = __qb([{ name: 'Fighter', levels: 6 }], 'CM1f');
  f.attrs[2] = 13; reconcileConHP(f); save();
  const fm0 = f.maxHP;
  adjustAttrDmg(2, 2); save();
  const down = f.maxHP === fm0 - 6;
  adjustAttrDmg(2, -2); save();
  const up = f.maxHP === fm0;
  return (floored && exact && stable && down && up) || { floored, exact, stable, down, up, m0, m: c.maxHP };
});

// ================= COM-2 — Full Rest leaves AP alone =================
await t('CM2. COM-2: HP Full Rest restores HP and NOT AP — ordinary AP renews at advancement (HH p.54)', () => {
  const c = __qb([{ name: 'Tough Hero', levels: 5 }], 'CM2');
  c.ap = 2; c.apMax = 7; c.currentHP = c.maxHP - 10; save();
  adjustHP('full');
  const hp = c.currentHP === c.maxHP;
  const ap = c.ap === 2;                                         // untouched — her 2→7 refresh is gone
  return (hp && ap) || { hp, ap, apNow: c.ap };
});

// ================= COM-3 — a failed save never heals =================
await t('CM3. COM-3 (Adam\'s precedence): the worse outcome stands — a failed save never raises HP', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'CM3');
  c.attrs[2] = 13; save();
  // her case: already at −13 — the failed save must NOT raise to −1
  c.currentHP = -13;
  _mdtPending = { cid: c.id, amt: 69, nl: false, dc: 17 };
  mdtResolve('failLethal');
  const staysDown = c.currentHP === -13;
  // a healthy victim falls to the printed floor (−max(mod,1) = −1 at CON 13)
  c.currentHP = 56;
  _mdtPending = { cid: c.id, amt: 20, nl: false, dc: 15 };
  mdtResolve('failLethal');
  const floors = c.currentHP === -1;
  // nonlethal failure never raises either
  c.currentHP = -5;
  _mdtPending = { cid: c.id, amt: 20, nl: true, dc: 15 };
  mdtResolve('failNonlethal');
  const nlStays = c.currentHP === -5;
  return (staysDown && floors && nlStays) || { staysDown, floors, nlStays, hp: c.currentHP };
});

// ================= COM-5 — signed amounts refuse =================
await t('CM4. COM-5: negative, zero and non-finite amounts refuse before any mutation — damage never heals', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'CM4');
  c.currentHP = 40; c.nlDmg = 12; save();
  __setAdj('-4'); adjustHP('dmg');
  const dmgRefused = c.currentHP === 40;                         // her 60/56 reversal is dead
  __setAdj('-4'); adjustNL('dmg');
  const nlRefused = c.nlDmg === 12;
  __setAdj('0'); adjustHP('heal');
  const zeroRefused = c.currentHP === 40;
  __setAdj('abc'); adjustHP('dmg');
  const nanRefused = c.currentHP === 40;
  __setAdj('4'); adjustHP('dmg');
  const legal = c.currentHP === 36;
  return (dmgRefused && nlRefused && zeroRefused && nanRefused && legal) || { dmgRefused, nlRefused, zeroRefused, nanRefused, legal };
});

// ================= COM-6 — Improved Critical reaches the strip =================
await t('CM5. COM-6: Improved Critical doubles the threat band — and never stacks with Keen', async () => {
  const c = __qb([{ name: 'Fighter', levels: 8 }], 'CM5');
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true });
  const it = c.items.find(x => x.ref === 'Longsword');
  const strip = () => computeEquippedWeaponSummaries(c)[0].statStrip;
  const base = /19–20\/×2/.test(strip());
  c.feats = (c.feats || []).concat([{ name: 'Improved Critical', param: 'Longsword' }]);
  const feat = /17–20\/×2 \(Improved Critical\)/.test(strip());
  it.enchant = { enh: 1, abilities: ['Keen'], imbued: false, overCap: false };
  const noStack = /17–20\/×2 \(Keen \+ Improved Critical — no stack\)/.test(strip());
  c.feats = c.feats.filter(f => f.name !== 'Improved Critical');
  const keenAlone = /17–20\/×2 \(Keen\)/.test(strip());
  return (base && feat && noStack && keenAlone) || { base, feat, noStack, keenAlone, s: strip() };
});

// ================= COM-7 — the threshold adjustment re-evaluates =================
await t('CM6. COM-7: raising the threshold past the pending hit CLOSES the invalid save prompt', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'CM6');
  c.attrs[2] = 13; c.mdtAdj = 0; save();
  _mdtPending = null;
  mdtPrompt(c, 16);                                              // 16 ≥ threshold 13 — pending
  const pends = !!_mdtPending;
  c.mdtAdj = 4; save();                                          // threshold 17 now exceeds the hit
  mdtReevaluate();
  const closed = _mdtPending === null;                           // her "16 meets threshold 19" offer is dead
  c.mdtAdj = 0; save();
  mdtPrompt(c, 16);
  const still = !!_mdtPending;                                   // the honest case still prompts
  _mdtPending = null; const h = document.getElementById('mdt-host'); if (h) h.innerHTML = '';
  // the pre-damage control exists beside the HP strip
  renderTracker();
  const preField = !!document.getElementById('tr-mdt-adj');
  return (pends && closed && still && preField) || { pends, closed, still, preField };
});

// ================= COM-8 — Skeletal Reinforcement derives =================
await t('CM7. COM-8: Skeletal Reinforcement\'s +3 is DERIVED, stacks with the feat, and flags a manual double-count', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'CM7');
  c.attrs[2] = 13; c.mdtAdj = 0; c.mutations = []; save();
  const bare = mdtThreshold(c).thr === 13;
  c.mutations.push({ name: 'Skeletal Reinforcement', kind: 'advantage', mp: 5 });
  const derived = mdtThreshold(c).thr === 16;                    // her expected automated total
  c.feats = (c.feats || []).concat([{ name: 'Improved Damage Threshold' }]);
  const stacked = mdtThreshold(c).thr === 19;                    // +3 feat + 3 mutation, per the print
  c.mdtAdj = 3;
  const warns = mdtThreshold(c).doubleCountWarn === true;        // the migration guard
  return (bare && derived && stacked && warns) || { bare, derived, stacked, warns, thr: mdtThreshold(c).thr };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
