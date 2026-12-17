// _probe_equipment.mjs — §298: THE UNIFIED EQUIPMENT DOCKET (Astra's two
// studies, E1–E8 + EI-1–EI-7, collated 2026-12-17; Adam's EI-1 gavel =
// grade-scaled hybrid: dual ceilings, lower governs, TS0 items eligible).
// Written FAILING-FIRST: expectations are the post-wire contract; controls
// (CTRL-*) must pass before AND after.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8819, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8819/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof renderGear === "function" && typeof MAGIC_ITEMS_DB !== "undefined"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 300))); } catch (e) { mark(id, false, String(e).slice(0, 300)); } };

// ---- harness: chars with tracked wealth + routed modal stubs ----
await page.evaluate(() => {
  window.__mk = (id, tech) => ({
    id, name: 'Probe ' + id, attrs: [10, 10, 10, 10, 10, 10],
    classes: [{ name: 'Strong Hero', tier: 'hero', level: 1 }],
    feats: [], mutations: [], talents: [], powers: [], skills: {}, items: [],
    totalLvl: 1, ecl: 1, xp: 0, xpNext: 1000, apMax: 5, wealthScore: 20, funds: 100000000,
    sixLevels: { arcane: 5, divine: 0, heroic: 5, mutation: 0, psionic: 5, tech },
  });
  window.__boot = (tech) => {
    chars.length = 0; chars.push(__mk('probe-eq', tech)); curId = 'probe-eq';
    try { showPage('gear'); } catch (e) {}
    renderGear();
    return chars[0];
  };
  // Routed stubs: route by title substring → chooser over the options.
  // __routes = [[/regex on title/, (opts) => option-or-null], ...] first match wins.
  window.__routes = [];
  window.__modalLog = [];
  window.openChoiceModal = (title, opts, cb) => {
    __modalLog.push(title);
    for (const [re, pick] of __routes) if (re.test(title)) { cb(pick(opts, title)); return; }
    cb(opts[0]);
  };
  window.__confirms = [];           // queue of booleans; empty = true
  window.__confirmLog = [];
  window.confirmModal = async (msg) => { __confirmLog.push(String(msg)); return __confirms.length ? __confirms.shift() : true; };
  window.__buy = (opts) => opts.find(o => o.startsWith('💰')) || opts[0];
});

// ================= CLUSTER 1 — ITEM IDENTITY =================
await t('EQ1-E4. the WAND Invisibility charges the wand price and stores its identity', async () => {
  const c = __boot(5);
  const wand = MAGIC_ITEMS_DB.find(m => m.name === 'Invisibility' && m.type === 'wand');
  if (!wand) return { note: 'no wand row' };
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  const f0 = c.funds;
  _magicBrowseList = [wand];
  await addMagicFromBrowse(0);
  const it = (c.items || []).filter(x => x.catalogue === 'magic').pop();
  const spent = f0 - c.funds;
  // the wand is 4,500 gp = 450,000 units — NOT the ring's 20,000 gp
  return (!!it && spent === 450000 && it.refType === 'wand') || { spent, refType: it && it.refType };
});

// ================= CLUSTER 2 — ONE TRANSACTION WORKFLOW =================
await t('EQ2-E1. a tiered item charges the CHOSEN tier price (Cloak of Resistance +5 = 25,000 gp)', async () => {
  const c = __boot(5);
  const cloak = MAGIC_ITEMS_DB.find(m => m.name === 'Cloak of Resistance');
  __routes.length = 0;
  __routes.push([/which tier/, (opts) => opts.find(o => o.startsWith('+5'))]);
  __routes.push([/how does it come/, __buy]);
  const f0 = c.funds;
  _magicBrowseList = [cloak];
  await addMagicFromBrowse(0);
  await new Promise(r => setTimeout(r, 80));   // the tier modal's callback finishes async
  const it = (c.items || []).filter(x => x.catalogue === 'magic' && x.ref === 'Cloak of Resistance').pop();
  const spent = f0 - c.funds;
  return (!!it && it.tier === 5 && spent === 2500000) || { spent, tier: it && it.tier };
});

await t('EQ3a-EI2. the enchant builder\'s mastercraft entry CHARGES (no free grade)', async () => {
  const c = __boot(5);
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  __routes.length = 0;
  __routes.push([/How is the difference met/, (opts) => opts.find(o => o.startsWith('💰'))]);
  const f0 = c.funds;
  __confirms.length = 0;             // confirm "Apply +1 & continue" → true
  openEnchantBuilder(it.id);
  await new Promise(r => setTimeout(r, 50));
  try { closeEnchantModal(); } catch (e) {}
  const paid = f0 - c.funds;
  return (!!(it.mastercraft && it.mastercraft.bonus === 1) && paid > 0) || { paid, mc: it.mastercraft };
});

await t('EQ3b-EI2. cancelling the charge leaves NO grade behind', async () => {
  const c = __boot(5);
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  __routes.length = 0;
  __routes.push([/How is the difference met/, () => null]);   // cancel the payment
  __confirms.length = 0;
  openEnchantBuilder(it.id);
  await new Promise(r => setTimeout(r, 50));
  try { closeEnchantModal(); } catch (e) {}
  return (!it.mastercraft) || { mc: it.mastercraft };
});

await t('EQ4-EI2. mastercraft None on an enchanted base is REFUSED (resolve the investment first)', async () => {
  const c = __boot(5);
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 1, target: 'defense' };
  it.enchant = { enh: 1, abilities: [], imbued: false, overCap: false };
  __routes.length = 0; __confirms.length = 0;
  await setItemMastercraft(it.id, 0);
  return (!!(it.mastercraft && it.mastercraft.bonus === 1)) || { mc: it.mastercraft };
});

// ================= CLUSTER 3 — ONE ELIGIBILITY CALCULATION =================
await t('EQ5a-EI1. the GRADE ceiling binds: +4 enchant on a mastercraft +1 base needs the GM door', async () => {
  const c = __boot(5);
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 1, target: 'attack' };
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  // decline the GM door → not saved
  _enchantState = { itemId: it.id, enh: 4, abilities: new Set(), imbued: false };
  __confirms.length = 0; __confirms.push(false);
  await saveEnchant();
  const refused = !it.enchant;
  // accept it → saved flagged
  _enchantState = { itemId: it.id, enh: 4, abilities: new Set(), imbued: false };
  __confirms.length = 0; __confirms.push(true);
  await saveEnchant();
  const flagged = !!(it.enchant && it.enchant.enh === 4 && it.enchant.overCap);
  return (refused && flagged) || { refused, flagged, ench: it.enchant };
});

await t('EQ5b-EI1. mastercraft +3 carries +5 clean (grade cap 10, TS cap 10 — no flag)', async () => {
  const c = __boot(5);
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 3, target: 'attack' };
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  __confirms.length = 0;
  _enchantState = { itemId: it.id, enh: 5, abilities: new Set(), imbued: false };
  await saveEnchant();
  return (!!(it.enchant && it.enchant.enh === 5 && !it.enchant.overCap)) || { ench: it.enchant };
});

await t('EQ5c-EI1. LOWERING the grade below the live investment is refused (+3→+1 under a +5 enchant)', async () => {
  const c = __boot(5);
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 3, target: 'attack' };
  it.enchant = { enh: 5, abilities: [], imbued: false, overCap: false };
  __routes.length = 0; __confirms.length = 0;
  await setItemMastercraft(it.id, 1);
  return (!!(it.mastercraft && it.mastercraft.bonus === 3)) || { mc: it.mastercraft };
});

await t('EQ6-EI5. property applicability: Animated is shield-only, Slick armor-only, resistance shared', async () => {
  const leather = getCatalogueEntry('armor', 'Leather');
  const shield = getCatalogueEntry('armor', 'Shield, heavy steel');
  if (typeof enchantAbilityDefsFor !== 'function') return { note: 'enchantAbilityDefsFor absent' };
  const aNames = enchantAbilityDefsFor('armor', leather).map(d => d.name);
  const sNames = enchantAbilityDefsFor('armor', shield).map(d => d.name);
  const ok = !aNames.includes('Animated') && aNames.includes('Slick') && aNames.includes('Acid Resistance')
    && sNames.includes('Animated') && !sNames.includes('Slick') && sNames.includes('Acid Resistance')
    && aNames.includes('Fire Resistance') && sNames.includes('Fire Resistance');
  return ok || { aHasAnimated: aNames.includes('Animated'), sHasSlick: sNames.includes('Slick'), aN: aNames.length, sN: sNames.length };
});

await t('EQ6b-EI5. saving Animated onto Leather is refused at the gate', async () => {
  const c = __boot(5);
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 3, target: 'defense' };
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  __confirms.length = 0; __confirms.push(true, true, true);
  _enchantState = { itemId: it.id, enh: 1, abilities: new Set(['Animated']), imbued: false };
  await saveEnchant();
  return (!it.enchant || !(it.enchant.abilities || []).includes('Animated')) || { ench: it.enchant };
});

await t('EQ12-scenCap. the scenario mastercraft cap REFUSES (GM door), never silently clamps', async () => {
  const c = __boot(1);   // TS1 scenario: cap +1
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  __routes.length = 0;
  __routes.push([/How is the difference met/, (opts) => opts.find(o => o.startsWith('🎁'))]);
  // decline the GM door → unchanged
  __confirms.length = 0; __confirms.push(false);
  await setItemMastercraft(it.id, 3);
  const refused = !it.mastercraft;
  // accept → the full +3 stands (the 10th-level-Techsmith door), not a clamp to +1
  __confirms.length = 0; __confirms.push(true);
  await setItemMastercraft(it.id, 3);
  const granted = !!(it.mastercraft && it.mastercraft.bonus === 3);
  return (refused && granted) || { refused, granted, mc: it.mastercraft };
});

// ================= EI-3 — RESALE VALUATION =================
await t('EQ8-EI3. resale values named conversions at the PUBLISHED price (helper contract)', async () => {
  if (typeof sellBaseValueOf !== 'function') return { note: 'sellBaseValueOf absent' };
  const c = __boot(9);
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  // Banded Mail of Luck (enchanted conversion, 18,900 gp published)
  _magicBrowseList = [MAGIC_ITEMS_DB.find(m => m.name === 'Banded Mail of Luck')];
  await addMagicFromBrowse(0);
  const bm = (c.items || []).filter(x => x.customName === 'Banded Mail of Luck').pop();
  // Mithral Shirt (special-material conversion, 1,100 gp published)
  _magicBrowseList = [MAGIC_ITEMS_DB.find(m => m.name === 'Mithral Shirt')];
  await addMagicFromBrowse(0);
  const ms = (c.items || []).filter(x => x.customName === 'Mithral Shirt').pop();
  if (!bm || !ms) return { note: 'conversions missing', bm: !!bm, ms: !!ms };
  const vBm = sellBaseValueOf(bm, getCatalogueEntry(bm.catalogue, bm.ref, bm.refType), 9);
  const vMs = sellBaseValueOf(ms, getCatalogueEntry(ms.catalogue, ms.ref, ms.refType), 9);
  // tiered magic item: the chosen tier's price, not the base row's
  const cloak = { catalogue: 'magic', ref: 'Cloak of Resistance', tier: 5 };
  const vCk = sellBaseValueOf(cloak, getCatalogueEntry('magic', 'Cloak of Resistance'), 9);
  return (vBm.units === 1890000 && vMs.units === 110000 && vCk.units === 2500000)
    || { bm: vBm.units, ms: vMs.units, ck: vCk.units };
});

// ================= CLUSTER 5 — REMOVAL RESOLVES INVESTMENTS =================
await t('EQ7-E2. removing an activated device ends its Boon (and orphans get pruned)', async () => {
  const c = __boot(8);
  await addItemToChar('equipment', 'Hologuise', 'carried', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  __routes.length = 0; __confirms.length = 0;
  await toggleGearActive(it.id);
  const litUp = (c.activeEffects || []).some(a => a.gearItemId === it.id);
  removeItemFromChar(it.id);
  const cleared = !(c.activeEffects || []).some(a => a.gearItemId === it.id);
  // a legacy orphan (bad save) gets swept
  c.activeEffects = c.activeEffects || [];
  c.activeEffects.push({ id: 'ae-ghost', gear: true, gearItemId: 'item_ghost', name: 'Ghost Boon', effects: [] });
  if (typeof pruneOrphanGearBoons === 'function') pruneOrphanGearBoons(c);
  const swept = !(c.activeEffects || []).some(a => a.gearItemId === 'item_ghost');
  return (litUp && cleared && swept) || { litUp, cleared, swept, prune: typeof pruneOrphanGearBoons };
});

// ================= CLUSTER 4 — DISPLAY TELLS THE TRUTH =================
await t('EQ9-E6. an equipped magic item in a group-less slot still renders in the slot table', async () => {
  const c = __boot(5);
  c.items.push({ id: 'item_slotless', catalogue: 'magic', ref: 'Cloak of Resistance', customName: 'Skin of the Defender', slot: 'armor', equipped: true, tier: 3 });
  const html2 = magicSlotRowsHTML(c, false);
  return (/Skin of the Defender/.test(html2)) || { shown: false };
});

await t('EQ10-print. the print sheet carries identities, tiers, designations, and carried items', async () => {
  const c = __boot(5);
  c.items.push({ id: 'item_tat', catalogue: 'magic', ref: 'Imbued Tattoo (1st-Level Power)', customName: 'Imbued Tattoo of Astral Construct', imbued: { name: 'Astral Construct', lvl: 1, kind: 'power' }, slot: 'tattoo', equipped: true });
  c.items.push({ id: 'item_dor', catalogue: 'magic', ref: 'Dorje (1st-Level Power)', customName: 'Dorje of Energy Ray', imbued: { name: 'Energy Ray', lvl: 1, kind: 'power' }, slot: 'carried', equipped: false });
  c.items.push({ id: 'item_clk', catalogue: 'magic', ref: 'Cloak of Resistance', tier: 5, slot: 'shoulders', equipped: true });
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const lw = c.items[c.items.length - 1];
  lw.mastercraft = { bonus: 1, target: 'defense' };
  lw.enchant = { enh: 1, abilities: [], imbued: true, overCap: false };
  lw.equipped = true;
  printSheet();
  const ps = document.getElementById('print-sheet').innerHTML;
  const okTat = ps.includes('Astral Construct');
  const okDor = ps.includes('Dorje of Energy Ray');
  const okTier = /Cloak of Resistance \+5/.test(ps);
  const okImb = /Imbued/.test(ps) && /\+1 .{0,30}Leather|Leather.{0,60}Imbued|Imbued.{0,60}Leather/.test(ps);
  return (okTat && okDor && okTier && okImb) || { okTat, okDor, okTier, okImb };
});

await t('EQ11-E8. an item saved under old casing still resolves its firm-wired effect', async () => {
  const c = __boot(5);
  c.items.push({ id: 'item_cased', catalogue: 'magic', ref: 'amulet of health', tier: 4, slot: 'neck', equipped: true });
  const b = attrItemBonuses(c);
  return (b.best[2] === 4) || { conBonus: b.best[2] };
});

await t('EQ13-E3. renderSheet refreshes the Sheet slot table (no cross-hero bleed)', async () => {
  const c = __boot(5);
  c.items.push({ id: 'item_ring1', catalogue: 'magic', ref: 'Invisibility', refType: 'ring', customName: 'Probe Ring Alpha', slot: 'ring', equipped: true });
  renderGear();
  const had = (document.getElementById('sheet-magic-slots') || {}).innerHTML || '';
  chars.push(__mk('probe-eq2', 5)); curId = 'probe-eq2';
  renderSheet();
  const now = (document.getElementById('sheet-magic-slots') || {}).innerHTML || '';
  return (/Probe Ring Alpha/.test(had) && !/Probe Ring Alpha/.test(now)) || { had: /Probe Ring Alpha/.test(had), still: /Probe Ring Alpha/.test(now) };
});

// ========== §299 — THE SUBSTANCE SITTING + Astra's verification residuals ==========
await t('EQ14-EI3b. mcOnly conversions count LATER investment at resale (Mithral Shirt +1 → 2,100 gp)', async () => {
  const c = __boot(9);
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  _magicBrowseList = [MAGIC_ITEMS_DB.find(m => m.name === 'Mithral Shirt')];
  await addMagicFromBrowse(0);
  const ms = (c.items || []).filter(x => x.customName === 'Mithral Shirt').pop();
  if (!ms) return { note: 'no conversion' };
  ms.enchant = { enh: 1, abilities: [], imbued: true, overCap: false };   // the paid first +1 (1,000 gp armor)
  const v = sellBaseValueOf(ms, getCatalogueEntry(ms.catalogue, ms.ref, ms.refType), 9);
  return (v && v.units === 210000) || { units: v && v.units };
});

await t('EQ15-E5. robe/armor body occupancy gates auto-equip in BOTH orders', async () => {
  const c = __boot(5);
  __routes.length = 0; __confirms.length = 0;
  // order 1: robe first, then armor — the armor must arrive unequipped
  const robeDef = MAGIC_ITEMS_DB.find(m => m.name === 'Robe of Blending') ? 'Robe of Blending' : null;
  if (robeDef) { await addItemToChar('magic', robeDef, 'robe', { skipPurchase: true, refType: 'wondrous' }); }
  else { c.items.push({ id: 'item_robe', catalogue: 'magic', ref: 'Robe of Blending', slot: 'robe', equipped: true }); }
  const robe = c.items[c.items.length - 1]; robe.equipped = true;
  await addItemToChar('armor', 'Padded', 'armor', { skipPurchase: true });
  const pad = c.items[c.items.length - 1];
  const order1 = robe.equipped && !pad.equipped;
  // order 2 (the already-correct direction, kept as the control): armor first, then robe stays unequipped
  const c2 = __boot(5);
  await addItemToChar('armor', 'Padded', 'armor', { skipPurchase: true });
  const pad2 = c2.items[c2.items.length - 1];
  c2.items.push({ id: 'item_robe2', catalogue: 'magic', ref: 'Robe of Blending', slot: 'robe', equipped: false });
  const order2 = pad2.equipped && !c2.items[c2.items.length - 1].equipped;
  return (order1 && order2) || { order1, order2, padEq: pad.equipped };
});

await t('EQ16-flags. the ⚑ state is DERIVED: legacy unflagged excess warns; stale approvals clear', async () => {
  if (typeof enchantExcessOf !== 'function') return { note: 'enchantExcessOf absent' };
  const c = __boot(5);
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  // legacy pre-fix record: +5 on MC +1, overCap false → current excess, unapproved
  it.mastercraft = { bonus: 1, target: 'defense' };
  it.enchant = { enh: 5, abilities: [], imbued: true, overCap: false };
  const legacy = enchantExcessOf(it, getCatalogueEntry('armor', 'Leather'));
  const legacyOk = !!(legacy && legacy.over === 2 && legacy.approved === false);
  // stale approval: approved +4 on MC +1, then the grade rises to +3 → within caps → no flag
  it.enchant = { enh: 4, abilities: [], imbued: false, overCap: true };
  it.mastercraft = { bonus: 3, target: 'defense' };
  const stale = enchantExcessOf(it, getCatalogueEntry('armor', 'Leather'));
  return (legacyOk && stale === null) || { legacy, stale };
});

await t('EQ17-EI6/7w. weapon rows carry the mode and the GM chip on sheet AND print', async () => {
  const c = __boot(5);
  await addItemToChar('weapon', 'Club', 'main_hand', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.equipped = true;
  it.mastercraft = { bonus: 1, target: 'attack' };
  it.enchant = { enh: 3, abilities: ['Flaming'], imbued: true, overCap: true };   // approved over-grade (+4 > cap 3)
  renderSheet();
  const armHtml = (document.getElementById('sh-armaments') || {}).innerHTML || '';
  const rowMatch = /Club[\s\S]{0,2500}?<\/tr>/.exec(armHtml);
  const row = rowMatch ? rowMatch[0] : '';
  const sheetOk = /Imbued/.test(row) && /⚑/.test(row);
  printSheet();
  const ps = document.getElementById('print-sheet').innerHTML;
  const pRowMatch = /Club[\s\S]{0,400}?<\/tr>/.exec(ps);
  const pRow = pRowMatch ? pRowMatch[0] : '';
  const printOk = /Imbued/.test(pRow) && /⚑/.test(pRow);
  return (sheetOk && printOk) || { sheetOk, printOk, row: row.slice(0, 120) };
});

await t('EQ18-substance. the weapon substance shelf stores Bronze (9 / 25-per-inch, ⚒ Forgiving) and names it', async () => {
  if (typeof SUBSTANCES_DB === 'undefined') return { note: 'SUBSTANCES_DB absent' };
  const c = __boot(1);
  const s = SUBSTANCES_DB['Bronze'];
  const dataOk = s && s.ts === 1 && s.hard === 9 && s.hpInch === 25 && s.temper === 'forgiving';
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true, substance: 'Bronze' });
  const it = c.items[c.items.length - 1];
  const stored = it.substance === 'Bronze';
  const named = /Bronze/.test(itemDisplayName(it));
  const obs = SUBSTANCES_DB['Obsidian / Flint'];
  const obsOk = obs && obs.hard === 8 && obs.hpInch === 5;   // Adam's 12-17 ruling
  return (dataOk && stored && named && obsOk) || { dataOk, stored, named, obsOk };
});

await t('EQ19-effTS. effective item TS = higher of design and substance (Duralloy buckler TS6; adamantine spear TS1 → cap 10)', async () => {
  if (typeof effectiveItemTsOf !== 'function') return { note: 'effectiveItemTsOf absent' };
  const c = __boot(9);
  // armor path: the existing alloy field (Astra's Buckler case)
  await addItemToChar('armor', 'Buckler', 'off_hand', { skipPurchase: true });
  const bk = c.items[c.items.length - 1];
  bk.alloy = 'Duralloy'; bk.mastercraft = { bonus: 3, target: 'defense' };
  const bkDef = getCatalogueEntry('armor', 'Buckler');
  const bkCaps = enchantCapsOf(bk, bkDef);
  const bkOk = effectiveItemTsOf(bk, bkDef) === 6 && bkCaps.cap === 6;
  // over the Duralloy ceiling needs the GM door now
  __routes.length = 0; __routes.push([/how does it come/, __buy]);
  __confirms.length = 0; __confirms.push(false);
  _enchantState = { itemId: bk.id, enh: 5, abilities: new Set(['Animated']), imbued: false };   // +2 bonus → +7 > the Duralloy +6
  await saveEnchant();
  const refused = !bk.enchant;
  // weapon path: a TS0 design in adamantine reads TS1 — the +10 band holds
  await addItemToChar('weapon', 'Spear', 'main_hand', { skipPurchase: true, substance: 'Adamantine' });
  const sp = c.items[c.items.length - 1];
  sp.mastercraft = { bonus: 3, target: 'attack' };
  const spDef = getCatalogueEntry('weapon', 'Spear');
  const spCaps = enchantCapsOf(sp, spDef);
  const spOk = effectiveItemTsOf(sp, spDef) === 1 && spCaps.cap === 10;
  return (bkOk && refused && spOk) || { bkTs: effectiveItemTsOf(bk, bkDef), bkCap: bkCaps.cap, refused, spTs: effectiveItemTsOf(sp, spDef), spCap: spCaps.cap };
});

// ========== §300 — Astra's S1–S5 (substances verification residuals) ==========
await t('EQ20-S1. named conversions carry their PUBLISHED durability + Exacting temperament', async () => {
  const c = __boot(9);
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  _magicBrowseList = [MAGIC_ITEMS_DB.find(m => m.name === 'Adamantine Breastplate')];
  await addMagicFromBrowse(0);
  const ab = (c.items || []).filter(x => x.customName === 'Adamantine Breastplate').pop();
  if (!ab) return { note: 'no conversion' };
  const g0 = armorItemIntegrity(ab);
  const base = g0.hardness === 20 && g0.maxHP === 100;
  ab.enchant = { enh: 1, abilities: [], imbued: false, overCap: false };
  const g1 = armorItemIntegrity(ab);
  const stacked = g1.hardness === 25 && g1.maxHP === 110;   // +5 hardness / +10 HP at aggregate +1, ONCE
  delete ab.enchant;
  const temper = substanceTemperOf(ab, getCatalogueEntry('armor', ab.ref)) === 'exacting';
  _magicBrowseList = [MAGIC_ITEMS_DB.find(m => m.name === 'Mithral Shirt')];
  await addMagicFromBrowse(0);
  const ms = (c.items || []).filter(x => x.customName === 'Mithral Shirt').pop();
  const g2 = armorItemIntegrity(ms);
  const msOk = g2.hardness === 10 && g2.maxHP === 60;
  await addItemToChar('armor', 'Chainmail', 'armor', { skipPurchase: true });
  const ch = c.items[c.items.length - 1];
  const gc = armorItemIntegrity(ch);
  const ctrl = gc.hardness === 5 && gc.maxHP === 25;   // plain steel: AC 5 → 5 / 25
  return (base && stacked && temper && msOk && ctrl) || { base: [g0.hardness, g0.maxHP], stacked: [g1.hardness, g1.maxHP], temper, ms: [g2.hardness, g2.maxHP], ctrl: [gc.hardness, gc.maxHP] };
});

await t('EQ21-S2. homebrew hb_substance reaches the effective-TS and temperament resolvers', () => {
  const hbM = { tl: 1, hb_substance: 'Megatanium', hb_hardness: 15, ac_bonus: 3, type: 'light' };
  const hbU = { tl: 1, hb_substance: 'Unobtanium', hb_hardness: 25, ac_bonus: 3, type: 'light' };
  const it = { catalogue: 'armor', ref: 'HB Probe', mastercraft: { bonus: 3, target: 'defense' } };
  const tsM = effectiveItemTsOf(it, hbM), tsU = effectiveItemTsOf(it, hbU);
  const capM = enchantCapsOf(it, hbM).cap, capU = enchantCapsOf(it, hbU).cap;
  const temper = substanceTemperOf(it, hbM) === 'exacting';
  return (tsM === 8 && tsU === 9 && capM === 4 && capU === 2 && temper) || { tsM, tsU, capM, capU, temper };
});

await t('EQ22-S3. a reforge that newly breaches a ceiling is a FRESH decision (scoped approvals)', async () => {
  const c = __boot(9);
  // approve +5 over the GRADE ceiling on MC +1
  await addItemToChar('armor', 'Buckler', 'off_hand', { skipPurchase: true });
  const bk = c.items[c.items.length - 1];
  bk.mastercraft = { bonus: 1, target: 'defense' };
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  __routes.push([/How is the difference met/, (opts) => opts.find(o => o.startsWith('🎁'))]);
  __confirms.length = 0; __confirms.push(true);
  _enchantState = { itemId: bk.id, enh: 5, abilities: new Set(), imbued: false };
  await saveEnchant();
  const scoped = !!(bk.enchant && bk.enchant.overCap && bk.enchant.overCapScope && bk.enchant.overCapScope.which === 'grade');
  // raise the grade — the grade excess clears
  __confirms.length = 0;
  await setItemMastercraft(bk.id, 3);
  const quiet = enchantExcessOf(bk, getCatalogueEntry('armor', 'Buckler')) === null;
  // reforge in Megatanium (TS8 → item ceiling +4): the OLD grade waiver must NOT cover it
  __confirmLog.length = 0;
  __confirms.length = 0; __confirms.push(false);   // decline the fresh decision
  await reforgeArmorItem(bk.id, 'Megatanium');
  const declined = !bk.alloy && __confirmLog.some(m => /Re-forging in Megatanium/.test(m));
  // accept it on the second try — the approval records the NEW scope
  __confirms.length = 0; __confirms.push(true);
  await reforgeArmorItem(bk.id, 'Megatanium');
  const ex = enchantExcessOf(bk, getCatalogueEntry('armor', 'Buckler'));
  const fresh = bk.alloy === 'Megatanium' && !!(ex && ex.approved && bk.enchant.overCapScope.which === 'ts');
  return (scoped && quiet && declined && fresh) || { scoped, quiet, declined, fresh, scope: bk.enchant && bk.enchant.overCapScope, alloy: bk.alloy };
});

await t('EQ23-S4. tech alloys on the weapon shelf; unknown keys refused visibly; out-of-era meets the door', async () => {
  const c = __boot(9);
  renderGear(); renderWeaponSubstanceSel();
  const sel = document.getElementById('gear-add-weapon-substance');
  const hasDuralloy = sel && [...sel.options].some(o => o.value === 'Duralloy');
  __routes.length = 0; __confirms.length = 0;
  const sp = await addItemToChar('weapon', 'Spear', 'main_hand', { skipPurchase: true, substance: 'Duralloy' });
  const stored = sp && sp.substance === 'Duralloy' && effectiveItemTsOf(sp, getCatalogueEntry('weapon', 'Spear')) === 6;
  // unknown key: refused visibly, item keeps standard make
  window.__toasts = []; const t0 = window.toast; window.toast = (m) => { __toasts.push(String(m)); };
  const vb = await addItemToChar('weapon', 'Spear', 'main_hand', { skipPurchase: true, substance: 'Vibranium' });
  window.toast = t0;
  const refusedKey = vb && !vb.substance && __toasts.some(m => /Unknown substance/.test(m));
  // out-of-era: TS0 scenario + Adamantine (TS1) → the GM door; decline → no item
  const c2 = __boot(0);
  const n0 = c2.items.length;
  __confirms.length = 0; __confirms.push(false);
  await addItemToChar('weapon', 'Spear', 'main_hand', { skipPurchase: true, substance: 'Adamantine' });
  const doorHeld = c2.items.length === n0 && __confirmLog.some(m => /Out-of-era|Tech Scale 1 substance/.test(m) || /Adamantine is a Tech Scale 1 substance/.test(m));
  return (hasDuralloy && stored && refusedKey && doorHeld) || { hasDuralloy, stored, refusedKey, doorHeld };
});

await t('EQ24-S5. the ceiling names the EFFECTIVE TS and the material travels in the name', async () => {
  const c = __boot(9);
  const sp = await addItemToChar('weapon', 'Spear', 'main_hand', { skipPurchase: true, substance: 'Duralloy' });
  sp.mastercraft = { bonus: 3, target: 'attack' };
  const named = enchantDisplayName(sp) === 'Duralloy Spear' && /Duralloy Spear/.test(itemDisplayName(sp));
  _enchantState = { itemId: sp.id, enh: 1, abilities: new Set(), imbued: false };
  renderEnchantModal();
  const body = (document.getElementById('enchant-modal-body') || {}).innerHTML || '';
  const attributed = /effective TS6/.test(body) && /Duralloy TS6/.test(body);
  try { closeEnchantModal(); } catch (e) {}
  return (named && attributed) || { named, attributed, name: enchantDisplayName(sp) };
});

// ================= CONTROLS — green before AND after =================
await t('CTRL-ladders. enchantTsCap TS0→+10 (Adam\'s gavel) · scenario MC caps 1/2/3', () => {
  return (enchantTsCap(0) === 10 && enchantTsCap(2) === 10 && enchantTsCap(3) === 8 && enchantTsCap(9) === 2
    && maxMastercraftBonus(1) === 1 && maxMastercraftBonus(3) === 2 && maxMastercraftBonus(4) === 3 && maxMastercraftBonus(0) === 0) || {
    ts0: enchantTsCap(0), mc1: maxMastercraftBonus(1) };
});

await t('CTRL-cost. the quadratic enchant pricing is untouched (+2 weapon = 8,000 gp)', () => {
  const info = enchantInfoOf({ catalogue: 'weapon', enchant: { enh: 2, abilities: [] } });
  return (info.cost === 8000) || { cost: info.cost };
});

await t('CTRL-mundane. a mundane purchase still charges the market-adjusted DC', async () => {
  const c = __boot(5);
  __routes.length = 0;
  __routes.push([/how does it come/, __buy]);
  const f0 = c.funds;
  await addItemToChar('armor', 'Leather', 'armor', {});
  const def = getCatalogueEntry('armor', 'Leather');
  const expect = dollarsForDC(marketAdjustedDC(parseInt(def.dc, 10) || 0, def.tl || 0, 5));
  return ((f0 - c.funds) === expect) || { spent: f0 - c.funds, expect };
});

const pass = results.filter(r => r.pass).length;
console.log(`\n${pass}/${results.length} checks passed${consoleErrors.length ? ` · console errors: ${consoleErrors.length}` : ' · 0 console errors'}`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 5).join('\n'));
await browser.close();
server.close();
process.exit(pass === results.length ? 0 : 1);
