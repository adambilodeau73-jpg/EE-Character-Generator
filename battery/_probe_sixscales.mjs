// _probe_sixscales.mjs — §301: THE SIX SCALES ENGINE (Astra's SS-1/2/3;
// Adam's five rulings 2026-12-17, docket D′). Failing-first fixtures from
// her study: the per-pool ceilings, the six disallowed multiclass cases,
// and the PP-leak table (Bard/Sorcerer/Warmind 5→0).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8821, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8821/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof computeCasterStats === "function" && typeof checkClassPrereqsFromArray === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 300))); } catch (e) { mark(id, false, String(e).slice(0, 300)); } };

await page.evaluate(() => {
  window.__mkS = (id, classes, six) => ({
    id, name: 'Probe ' + id, attrs: [10, 10, 10, 18, 18, 18],
    classes, feats: [], mutations: [], talents: [], powers: [], skills: {}, items: [],
    totalLvl: classes.reduce((s, e) => s + (e.level || 0), 0),
    ecl: classes.reduce((s, e) => s + (e.level || 0), 0), xp: 0, xpNext: 1000, apMax: 5,
    ...(six ? { sixLevels: six } : {}),
  });
  window.__bootS = (classes, six) => {
    chars.length = 0; chars.push(__mkS('probe-ss', classes, six)); curId = 'probe-ss';
    return chars[0];
  };
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.__confirms = [];
  window.confirmModal = async () => (__confirms.length ? __confirms.shift() : true);
  window.SIX = (o) => Object.assign({ arcane: 0, divine: 0, heroic: 5, mutation: 0, psionic: 0, tech: 5 }, o);
});

// ================= SS-1 — the per-pool scenario ceiling =================
await t('SS1a. Wizard 20 at Arcane 1: max spell level clamps to 5 (class row reaches 9)', () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }], SIX({ arcane: 1 }));
  const st = computeCasterStats(c);
  const c5 = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }], SIX({ arcane: 5 }));
  const st5 = computeCasterStats(c5);
  return (st.arcane.maxPowerLvl === 5 && st.arcane.scaleClamped === true && st5.arcane.maxPowerLvl === 9 && !st5.arcane.scaleClamped)
    || { at1: st.arcane.maxPowerLvl, at5: st5.arcane.maxPowerLvl };
});

await t('SS1b. each pool judged independently (Arcane 3 / Divine 7 / Psionic 2 → 5 / 9 / 5)', () => {
  const c = __bootS([
    { name: 'Wizard', tier: 'basic', level: 20 }, { name: 'Cleric', tier: 'basic', level: 20 }, { name: 'Psion', tier: 'basic', level: 20 },
  ], SIX({ arcane: 3, divine: 7, psionic: 2 }));
  const st = computeCasterStats(c);
  return (st.arcane.maxPowerLvl === 5 && st.divine.maxPowerLvl === 9 && st.psionic.maxPowerLvl === 5)
    || { a: st.arcane.maxPowerLvl, d: st.divine.maxPowerLvl, p: st.psionic.maxPowerLvl };
});

await t('SS1c. scale 0 marks the pool SUPPRESSED (records preserved)', () => {
  const c = __bootS([{ name: 'Psion', tier: 'basic', level: 8 }], SIX({ psionic: 0 }));
  const st = computeCasterStats(c);
  const legacy = __bootS([{ name: 'Psion', tier: 'basic', level: 8 }], null);   // no sixLevels: ungated
  const stL = computeCasterStats(legacy);
  return (st.psionic.suppressed === true && st.psionic.contributors.length > 0 && !stL.psionic.suppressed)
    || { sup: st.psionic.suppressed, ctr: st.psionic.contributors.length, legacySup: stL.psionic.suppressed };
});

// ================= SS-2 — one availability verdict at every door =================
await t('SS2a. the six disallowed multiclass cases all REFUSE (and name the scenario law)', () => {
  const CASES = [
    ['Wizard', SIX({ arcane: 0 })], ['Wizard', { arcane: 5, divine: 0, heroic: 5, mutation: 0, psionic: 0, tech: 0 }],
    ['Cleric', SIX({ divine: 0 })], ['Cleric', { arcane: 0, divine: 5, heroic: 5, mutation: 0, psionic: 0, tech: 0 }],
    ['Psion', SIX({ psionic: 0 })], ['Rogue', { arcane: 0, divine: 0, heroic: 5, mutation: 0, psionic: 0, tech: 0 }],
  ];
  const out = [];
  for (const [cls, six] of CASES) {
    const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 6 }], six);
    const r = classPrereqCheckOf(c, cls);
    out.push(!r.met && (r.missing || []).some(m => /Scenario availability/.test(m)));
  }
  return out.every(Boolean) || { out };
});

await t('SS2b. legal neighbors stay legal; a record with NO sixLevels is ungated', () => {
  const ok1 = classPrereqCheckOf(__bootS([{ name: 'Fighter', tier: 'ordinary', level: 6 }], SIX({ arcane: 1, tech: 1 })), 'Wizard').met;
  const ok2 = classPrereqCheckOf(__bootS([{ name: 'Fighter', tier: 'ordinary', level: 6 }], SIX({})), 'Fighter').met;
  const legacy = classPrereqCheckOf(__bootS([{ name: 'Fighter', tier: 'ordinary', level: 6 }], null), 'Wizard').met;
  return (ok1 && ok2 && legacy) || { ok1, ok2, legacy };
});

await t('SS2c. the Druid footnote: Cleric at Tech 0 / Divine 1+ refuses UNLESS the Druid option is held', () => {
  const six = { arcane: 0, divine: 3, heroic: 5, mutation: 0, psionic: 0, tech: 0 };
  const plain = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 6 }], six);
  const r1 = classPrereqCheckOf(plain, 'Cleric');
  const druid = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 6 }], six);
  druid.druidOption = true;
  const r2 = classPrereqCheckOf(druid, 'Cleric');
  return (!r1.met && (r1.missing || []).some(m => /Druid subclass/.test(m)) && r2.met)
    || { r1met: r1.met, miss: (r1.missing || [])[0], r2met: r2.met };
});

// ================= SS-3 — realm suppression (Astra's PP-leak table) =================
await t('SS3a. a suppressed cast spends NOTHING and the record stays (the PP leak, fixed)', async () => {
  const c = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 8 }], SIX({ arcane: 5 }));
  c.powers = [{ name: 'Burning Hands', pool: 'arcane' }];
  const before = getPoolPPState(c, 'arcane').current;
  c.realmOverlay = { name: 'Nullheim', reason: 'probe', axes: { arcane: 0 }, since: 'now' };
  await castPowerAt(0);
  const after = getPoolPPState(c, 'arcane').current;
  const kept = (c.powers || []).length === 1;
  const sup = getCasterPoolsInfo(c).arcane.suppressed === true;
  delete c.realmOverlay;
  const home = getCasterPoolsInfo(c).arcane.suppressed !== true && getPoolPPState(c, 'arcane').current === before;
  return (before === after && kept && sup && home) || { before, after, kept, sup, home };
});

await t('SS3b. the overlay governs scenarioTechScale (destination governs) and Return restores home', () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ tech: 5 }));
  const t0 = scenarioTechScale(c);
  c.realmOverlay = { axes: { tech: 0 } };
  const t1 = scenarioTechScale(c);
  delete c.realmOverlay;
  const t2 = scenarioTechScale(c);
  return (t0 === 5 && t1 === 0 && t2 === 5) || { t0, t1, t2 };
});

await t('SS3c. the realm panel handlers: Enter overlays, Return restores, origin untouched', async () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 4, tech: 5 }));
  try { showPage('sheet'); } catch (e) {}
  renderSheet();
  const sel = document.getElementById('realm-ax-arcane');
  if (!sel) return { note: 'panel absent' };
  sel.value = '0';
  (document.getElementById('realm-name') || {}).value = 'Nullheim';
  realmApplyOverlay();
  const applied = c.realmOverlay && c.realmOverlay.axes.arcane === 0 && c.sixLevels.arcane === 4;
  realmReturnHome();
  const returned = !c.realmOverlay && c.sixLevels.arcane === 4;
  return (!!applied && returned) || { applied, returned };
});

await t('SS3d. equipped supernatural items stand down at scale 0 (ownership preserved; don\'t-infer rule)', () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 0, divine: 0, psionic: 0 }));
  c.items.push({ id: 'i1', catalogue: 'magic', ref: 'Amulet of Health', tier: 4, slot: 'neck', equipped: true });
  const off = attrItemBonuses(c).best[2] === 0;
  c.sixLevels = SIX({ arcane: 0, divine: 3, psionic: 0 });
  const onViaDivine = attrItemBonuses(c).best[2] === 4;   // "Enchanted" never infers Arcane-vs-Divine
  const owned = c.items.length === 1;
  return (off && onViaDivine && owned) || { off, onViaDivine };
});

await t('SS3e. a suppressed weapon keeps its CRAFT and loses its dweomer (enh 0, mastercraft stands)', () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 0, divine: 0 }));
  c.items.push({ id: 'w1', catalogue: 'weapon', ref: 'Longsword', slot: 'main_hand', equipped: true,
    mastercraft: { bonus: 1, target: 'attack' }, enchant: { enh: 2, abilities: [], imbued: false, overCap: false }, gadgets: [] });
  const s = computeEquippedWeaponSummaries(c).find(x => /Longsword/.test(x.name));
  if (!s) return { note: 'no summary row' };
  const suppressed = s.realmSuppressed === true && s.ignoreHardness === 0;
  const mcStands = (s.mods || []).some(m => /Mastercraft \+1/.test(m.label)) && !(s.mods || []).some(m => /enhancement \(magic\)/i.test(m.label));
  const c2 = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 5 }));
  c2.items.push({ id: 'w2', catalogue: 'weapon', ref: 'Longsword', slot: 'main_hand', equipped: true,
    mastercraft: { bonus: 1, target: 'attack' }, enchant: { enh: 2, abilities: [], imbued: false, overCap: false }, gadgets: [] });
  const s2 = computeEquippedWeaponSummaries(c2).find(x => /Longsword/.test(x.name));
  const home = s2 && !s2.realmSuppressed && s2.ignoreHardness === 10;
  return (suppressed && mcStands && home) || { suppressed, mcStands, home };
});

// ========== §303 — the prep-path residuals (SS-11/SS-12; the ruled laws reach every door) ==========
await t('SS11. a PREPAID instance cannot release in a suppressed realm — and keeps for the return', async () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 7 }], SIX({ arcane: 5 }));
  const stats = computeCasterStats(c);
  const ctr = stats.arcane.contributors.find(x => x.class === 'Wizard');
  const key = 'Wizard:' + ctr.level;
  c.preparedSlots = { arcane: { [key]: [{ name: 'Light', dispName: 'Light', qty: 1, cast: 0, cost: 1, free: false, metas: [] }] } };
  // _prepCtrs is a top-level let — assign the binding directly (window.* is a different slot)
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'arcane', ctrKey: key, ctr, budget: (ctr.classPP || 0) + (ctr.classBonusPP || 0) });
  c.realmOverlay = { axes: { arcane: 0 } };
  await castPreparedAt(0, 0);
  const rec = c.preparedSlots.arcane[key][0];
  const held = rec.cast === 0;
  delete c.realmOverlay;
  await castPreparedAt(0, 0);
  const releasedOnce = rec.cast === 1;
  await castPreparedAt(0, 0);
  const noReuse = rec.cast === 1;   // qty 1 — the second click refuses
  return (held && releasedOnce && noReuse) || { held, releasedOnce, noReuse, cast: rec.cast };
});

await t('SS12. the preparation picker and doPrepare honor the live ceiling (Astral Projection at AS 1)', async () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }], SIX({ arcane: 1 }));
  c.powers = [{ name: 'Astral Projection', pool: 'arcane' }, { name: 'Light', pool: 'arcane' }];
  const stats = computeCasterStats(c);
  const ctr = stats.arcane.contributors.find(x => x.class === 'Wizard');
  const pc = { poolName: 'arcane', ctrKey: 'Wizard:' + ctr.level, ctr, budget: (ctr.classPP || 0) + (ctr.classBonusPP || 0) };
  const at1 = prepEligibleFor(c, pc);
  const clamped = at1.length > 0 && at1.every(e => e.lvl <= 5) && !at1.some(e => /Astral/.test(e.spell.name) && e.lvl === 9);
  // the stale-choice door: a level-9 selection declared before the realm
  // change meets the GM door; declined = nothing committed, nothing charged
  const astral = SPELLS_DB.find(s => s.name === 'Astral Projection');
  const pp0 = getPoolPPState(c, 'arcane').current;
  __confirms.length = 0; __confirms.push(false);
  await doPrepare(c, pc, { spell: astral, lvl: 9, cost: 17, dispName: 'Astral Projection' }, false);
  const refused = getPoolPPState(c, 'arcane').current === pp0 && !(c.preparedSlots && c.preparedSlots.arcane && Object.values(c.preparedSlots.arcane).some(l => l.some(r => /Astral/.test(r.name))));
  // control: at AS 5 the ninth level is offered
  const c5 = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }], SIX({ arcane: 5 }));
  c5.powers = [{ name: 'Astral Projection', pool: 'arcane' }];
  const st5 = computeCasterStats(c5);
  const ctr5 = st5.arcane.contributors.find(x => x.class === 'Wizard');
  const at5 = prepEligibleFor(c5, { poolName: 'arcane', ctrKey: 'Wizard:' + ctr5.level, ctr: ctr5, budget: 0 });
  const control = at5.some(e => /Astral/.test(e.spell.name) && e.lvl === 9);
  // suppressed pool prepares nothing
  const c0 = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }], SIX({ arcane: 5 }));
  c0.powers = [{ name: 'Astral Projection', pool: 'arcane' }];
  c0.realmOverlay = { axes: { arcane: 0 } };
  const st0 = computeCasterStats(c0);
  const ctr0 = st0.arcane.contributors.find(x => x.class === 'Wizard');
  const none = prepEligibleFor(c0, { poolName: 'arcane', ctrKey: 'Wizard:' + ctr0.level, ctr: ctr0, budget: 0 }).length === 0;
  return (clamped && refused && control && none) || { clamped, refused, control, none, n1: at1.length };
});

// ================= CONTROLS =================
await t('CTRL. all-5s scenario: nothing clamps, nothing suppresses (the battery\'s world)', () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }, { name: 'Psion', tier: 'basic', level: 20 }],
    { arcane: 5, divine: 5, heroic: 5, mutation: 0, psionic: 5, tech: 5 });
  const st = computeCasterStats(c);
  return (st.arcane.maxPowerLvl === 9 && st.psionic.maxPowerLvl === 9 && !st.arcane.suppressed && !st.arcane.scaleClamped)
    || { a: st.arcane.maxPowerLvl, p: st.psionic.maxPowerLvl };
});

const pass = results.filter(r => r.pass).length;
console.log(`\n${pass}/${results.length} checks passed${consoleErrors.length ? ` · console errors: ${consoleErrors.length}` : ' · 0 console errors'}`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 5).join('\n'));
await browser.close();
server.close();
process.exit(pass === results.length ? 0 : 1);
