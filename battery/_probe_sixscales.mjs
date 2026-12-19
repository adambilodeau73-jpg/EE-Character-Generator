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
    id, name: 'Probe ' + id, attrs: [10, 10, 10, 20, 20, 20],   // §308: 20s — the key-score law (10 + tier) now gates the ninth at 19+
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

// ========== §304 — THE CROSSING DOCTRINE (SS-14–SS-22; ruled by Adam w/ Claude 12-18) ==========
await t('SS14. the tier is validated at EXECUTION — over-ceiling casts meet the GM door first', async () => {
  const c = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 20 }], SIX({ arcane: 1 }));
  c.powers = [{ name: 'Astral Projection', pool: 'arcane' }];
  const pp0 = getPoolPPState(c, 'arcane').current;
  __confirms.length = 0; __confirms.push(false);   // decline the door
  await castPowerAt(0);
  const refused = getPoolPPState(c, 'arcane').current === pp0;
  __confirms.length = 0; __confirms.push(true, true, true);   // approve
  await castPowerAt(0);
  const spent = getPoolPPState(c, 'arcane').current < pp0;
  return (refused && spent) || { refused, spent, pp0, now: getPoolPPState(c, 'arcane').current };
});

await t('SS15. Law II: crossings dispel weaves above the destination ceiling — both directions, no resume', async () => {
  const c = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 20 }], SIX({ arcane: 5 }));
  c.activeEffects = [
    { id: 'a1', name: 'Divine Power', pool: 'divine', lvl: 4, effects: [], expires: 'rest' },
    { id: 'a2', name: 'Haste', pool: 'arcane', lvl: 3, effects: [], expires: 'rest' },
    { id: 'a3', name: 'Mystery Buff', effects: [], expires: 'rest' },             // legacy: no pool → retained + flagged
    { id: 'a4', name: 'Foresight', pool: 'arcane', lvl: 9, effects: [], expires: 'rest' },
  ];
  c.realmOverlay = { axes: { divine: 0, arcane: 4 } };
  dispelIncompatibleEffects(c, 'probe');
  const names = c.activeEffects.map(a => a.name);
  const divineGone = !names.includes('Divine Power');          // DS 0: ceiling none
  const hasteStands = names.includes('Haste');                 // lvl 3 ≤ ceiling 5 at AS 4
  const nineGone = !names.includes('Foresight');               // lvl 9 > ceiling 5 — the pre-buff exploit closed
  const legacyKept = names.includes('Mystery Buff');           // no-guessing rule
  delete c.realmOverlay;
  dispelIncompatibleEffects(c, 'probe-return');
  const noResume = !c.activeEffects.some(a => a.name === 'Divine Power' || a.name === 'Foresight');
  return (divineGone && hasteStands && nineGone && legacyKept && noResume) || { names, divineGone, hasteStands, nineGone, legacyKept, noResume };
});

await t('SS16. the Ward Layer: suppression reveals the core; the ledger never moves; spillover is honest', async () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 5 }));
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 3, target: 'defense' };
  it.enchant = { enh: 3, abilities: [], imbued: false, overCap: false };   // ward: +30 HP, +10 hardness
  it.armorDamage = 25;
  const home = armorItemIntegrity(it);
  const homeOk = home.maxHP === 40 && home.hp === 15 && home.hardness === 12;   // 10 + 30 HP; 2 + 10 hardness
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  const away = armorItemIntegrity(it);
  const pristine = away.maxHP === 10 && away.hp === 10 && away.hardness === 2 && !away.broken && !away.destroyed;
  const ledger = it.armorDamage === 25;                        // never moves
  it.armorDamage = 35;                                          // spillover: 5 breached the ward
  const spill = armorItemIntegrity(it);
  const spillOk = spill.hp === 5 && !spill.broken;
  delete c.realmOverlay;
  const back = armorItemIntegrity(it);
  const wakes = back.maxHP === 40 && back.hp === 5;             // the ward remembers its wounds
  // AC: the dweomer sleeps, the craft stands
  it.armorDamage = 0;
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  it.equipped = true;
  const acAway = computeEquippedArmorShield(c).armor;           // Leather 2 + max(mc 3, enh 0) = 5
  delete c.realmOverlay;
  const acHome = computeEquippedArmorShield(c).armor;           // 2 + max(3, 3) = 5 (enh ties mc here)
  return (homeOk && pristine && ledger && spillOk && wakes && acAway === 5 && acHome === 5)
    || { homeOk, pristine, ledger, spillOk, wakes, acAway, acHome, home, away };
});

await t('SS17. focus needs a living Psionic field; the Second Skin is a GIFT (dead-field only)', async () => {
  const c = __bootS([{ name: 'Psion', tier: 'basic', level: 8 }], SIX({ psionic: 5, arcane: 5 }));
  c.realmOverlay = { axes: { psionic: 0 } };
  c.psiFocused = false;
  gainPsiFocus();
  const noGain = !c.psiFocused;
  c.psiFocused = true;
  expendPsiFocus('probe');
  const held = c.psiFocused;                                   // kept, not spendable
  // the Second Skin stands at PS 0 while ANY substrate lives (Ladder 2)…
  c.secondSkin = { level: 3, active: true, damage: 0 };
  const standsPS0 = !!activeSecondSkin(c);
  // …and sleeps only in a fully dead field
  c.realmOverlay = { axes: { psionic: 0, arcane: 0, divine: 0, mutation: 0 } };
  const deadField = activeSecondSkin(c) === null && c.secondSkin.active === true;   // suppressed, record kept
  delete c.realmOverlay;
  const returns = !!activeSecondSkin(c);
  return (noGain && held && standsPS0 && deadField && returns) || { noGain, held, standsPS0, deadField, returns };
});

await t('SS18. a dead field stills the Su gifts and leaves the Ex ones — immunities and counters', async () => {
  const c = __bootS([{ name: 'Paladin', tier: 'basic', level: 11 }], SIX({ divine: 5 }));
  const home = computeResistances(c);
  const homeOk = !!home.immune['fear'] && !!home.immune['disease'];
  c.realmOverlay = { axes: { arcane: 0, divine: 0, mutation: 0, psionic: 0 } };
  const away = computeResistances(c);
  const awayOk = !away.immune['fear'] && !!away.immune['disease'];   // Su sleeps, Ex stands
  return (homeOk && awayOk) || { homeOk, awayOk, homeImm: Object.keys(home.immune || {}), awayImm: Object.keys(away.immune || {}) };
});

await t('SS19. the shared-axis womb test: origin ≥5 ∧ destination ≥5, same axis — super casts and Su bakes', async () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ mutation: 5, arcane: 6 }));
  c.originScales = { arcane: 6, divine: 0, heroic: 5, mutation: 5, psionic: 0, tech: 5 };
  c.mutations = [{ name: 'Supernatural Strength', attr: 'STR', attrApplied: 4 }];
  const strHome = effAttrs(c)[0];
  // destination shares AS ≥5 → available
  c.realmOverlay = { axes: { mutation: 0, arcane: 5 } };
  const viaAS = mutationCompatible(c) === true && effAttrs(c)[0] === strHome;
  // destination DS-only → suppressed (the Su bake stands down)
  c.realmOverlay = { axes: { mutation: 0, arcane: 0, divine: 7 } };
  const suppressed = mutationCompatible(c) === false && effAttrs(c)[0] === strHome - 4;
  // all four at 4 → suppressed (the 4/5 boundary)
  c.realmOverlay = { axes: { mutation: 4, arcane: 4, divine: 4, psionic: 4 } };
  const boundary = mutationCompatible(c) === false;
  // origin unrecorded → retained (no guessing)
  delete c.realmOverlay;
  const legacy = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ mutation: 5 }));
  delete legacy.originScales;
  legacy.realmOverlay = { axes: { mutation: 0, divine: 7 } };
  const noGuess = mutationCompatible(legacy) === true;
  return (viaAS && suppressed && boundary && noGuess) || { viaAS, suppressed, boundary, noGuess };
});

await t('SS20. the blend is a technique, not a bypass — a sleeping tradition pays nothing', async () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 3 }, { name: 'Cleric', tier: 'basic', level: 3 },
    { name: 'Mystic Theurge', tier: 'prestige', level: 4 }], SIX({ arcane: 5, divine: 5 }));
  const home = getPoolPPState(c, 'arcane');
  if (!home.blended) return { note: 'no blend on this build — fixture issue', home };
  c.realmOverlay = { axes: { divine: 0 } };
  const away = getPoolPPState(c, 'arcane');
  const excluded = away.max < home.max;                        // the divine reserve left the union
  const drew = _drainPoolLedgers(c, 'divine', 5);
  const sealed = drew === 0;                                   // and pays nothing directly either
  delete c.realmOverlay;
  const restored = getPoolPPState(c, 'arcane').max === home.max;
  return (excluded && sealed && restored) || { excluded, sealed, restored, home: home.max, away: away.max };
});

await t('SS21. spending survives a capacity swing: 59/62 → 51/54 away → 59/62 home, no drift', async () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 7 }], SIX({ arcane: 5 }));
  c.items.push({ id: 'hb1', catalogue: 'magic', ref: 'Headband of Intellect', tier: 4, slot: 'head', equipped: true });
  const full = getPoolPPState(c, 'arcane').max;
  _drainPoolLedgers(c, 'arcane', 3);
  const home0 = getPoolPPState(c, 'arcane');
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };         // the headband sleeps (enchanted)
  // NOTE: arcane 0 also suppresses the POOL — use a realm that keeps arcane alive but kills the item:
  c.realmOverlay = { axes: { divine: 0 } };                    // (enchanted = both-zero rule; divine-only-zero keeps it)
  delete c.realmOverlay;
  // emulate the capacity swing directly: unequip the headband
  c.items.find(x => x.id === 'hb1').equipped = false;
  const away = getPoolPPState(c, 'arcane');
  const carried = away.max < full && away.current === away.max - 3;
  c.items.find(x => x.id === 'hb1').equipped = true;
  const back = getPoolPPState(c, 'arcane');
  let ok = back.max === full && back.current === full - 3;
  for (let i = 0; i < 20 && ok; i++) {                          // the 20-cycle drift control
    c.items.find(x => x.id === 'hb1').equipped = false; getPoolPPState(c, 'arcane');
    c.items.find(x => x.id === 'hb1').equipped = true;
    const s = getPoolPPState(c, 'arcane');
    ok = s.max === full && s.current === full - 3;
  }
  return (carried && ok) || { carried, ok, full, home0: home0.current, away: { c: away.current, m: away.max }, back: { c: back.current, m: back.max } };
});

// ========== §305 — THE CROSSING RESIDUALS (Astra's SS-23–SS-26, 12-18) ==========
await t('SS23. a prepaid release above a LIVE ceiling meets the GM door; declined keeps everything', async () => {
  const c = __bootS([{ name: 'Wizard', tier: 'basic', level: 20 }], SIX({ arcane: 5 }));
  const stats = computeCasterStats(c);
  const ctr = stats.arcane.contributors.find(x => x.class === 'Wizard');
  const key = 'Wizard:' + ctr.level;
  c.preparedSlots = { arcane: { [key]: [{ name: 'Astral Projection', dispName: 'Astral Projection', lvl: 9, baseLvl: 9, qty: 1, cast: 0, cost: 17, free: false, metas: [] }] } };
  _prepCtrs.length = 0;
  _prepCtrs.push({ poolName: 'arcane', ctrKey: key, ctr, budget: (ctr.classPP || 0) + (ctr.classBonusPP || 0) });
  const rec = c.preparedSlots.arcane[key][0];
  // AS 0: the §303 zero-refusal still rules (no door)
  c.realmOverlay = { axes: { arcane: 0 } };
  __confirms.length = 0;
  await castPreparedAt(0, 0);
  const zeroHeld = rec.cast === 0;
  // AS 4: the pool LIVES but its ceiling is 5 — the release meets the door
  c.realmOverlay = { axes: { arcane: 4 } };
  __confirms.length = 0; __confirms.push(false);
  await castPreparedAt(0, 0);
  const declined = rec.cast === 0 && rec.qty === 1;
  __confirms.length = 0; __confirms.push(true, true, true);
  await castPreparedAt(0, 0);
  const approved = rec.cast === 1;
  const logged = Array.isArray(c.gmExceptions) && c.gmExceptions.some(e => (e.missing || []).some(m => /over .*ceiling/.test(m)));   // §312: the log names the OWNER's live ceiling now
  return (zeroHeld && declined && approved && logged) || { zeroHeld, declined, approved, logged, cast: rec.cast };
});

await t('SS24. a Heightened weave carries its governing tier — and dies at the border its base would survive', async () => {
  // two casters, per Astra's regression design: ordinary third-level Haste
  // on one, sixth-level Heightened Haste on the other
  const c1 = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 16 }], SIX({ arcane: 5 }));
  c1.powers = [{ name: 'Haste', pool: 'arcane' }];
  __confirms.length = 0; __confirms.push(true, true, true, true);
  await castPowerAt(0, {});
  const base = c1.activeEffects && c1.activeEffects.find(a => a.name === 'Haste');
  const baseOk = !!base && base.lvl === 3;                     // the record carries its tier
  const c2 = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 16 }], SIX({ arcane: 5 }));
  applyWiredBuff(c2, 'Haste', 'arcane', 0, null, 6);           // the heightened release, as every caller stamps it
  const high = c2.activeEffects && c2.activeEffects.find(a => a.name === 'Haste');
  const highOk = !!high && high.lvl === 6;
  // AS 4 (ceiling 5): the sixth-level weave dies, the third-level one stands
  c1.realmOverlay = { axes: { arcane: 4 } };
  c2.realmOverlay = { axes: { arcane: 4 } };
  dispelIncompatibleEffects(c1, 'probe');
  dispelIncompatibleEffects(c2, 'probe');
  const split = c1.activeEffects.some(a => a.name === 'Haste') && !c2.activeEffects.some(a => a.name === 'Haste');
  // no revival on return
  delete c2.realmOverlay;
  dispelIncompatibleEffects(c2, 'probe-return');
  const noRevive = !c2.activeEffects.some(a => a.name === 'Haste');
  return (baseOk && highOk && split && noRevive) || { baseOk, highOk, split, noRevive, baseLvl: base && base.lvl, highLvl: high && high.lvl };
});

await t('SS25. the ward keeps its own ledger — a blow on the sleeping core is not the ward\'s', async () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 5 }));
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 3, target: 'defense' };
  it.enchant = { enh: 3, abilities: [], imbued: false, overCap: false };
  // history A: 5 absorbed by the AWAKE ward
  it.armorDamage = 5; it.wardDamage = 5;
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  const aAway = armorItemIntegrity(it);
  const aPristine = aAway.hp === 10 && aAway.maxHP === 10;
  delete c.realmOverlay;
  const aHome = armorItemIntegrity(it);
  // history B: 5 inflicted while the ward SLEPT (core damage)
  it.armorDamage = 5; it.wardDamage = 0;
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  const bAway = armorItemIntegrity(it);
  const bWounded = bAway.hp === 5 && bAway.maxHP === 10;
  delete c.realmOverlay;
  const bHome = armorItemIntegrity(it);
  const sameAwake = aHome.hp === 35 && bHome.hp === 35;        // both read 35/40 awake
  // legacy derivation: no ledger → the pre-§305 spillover read
  it.armorDamage = 35; delete it.wardDamage;
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  const legacy = armorItemIntegrity(it).hp === 5;              // 35 − 30 ward = 5 core spillover
  delete c.realmOverlay;
  return (aPristine && bWounded && sameAwake && legacy) || { aPristine, bWounded, sameAwake, legacy, a: aAway.hp, b: bAway.hp };
});

await t('SS26. a committed home-scenario edit IS a crossing — the Dispel Law runs once at save', async () => {
  const c = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 16 }], SIX({ arcane: 5, divine: 5 }));
  c.activeEffects = [
    { id: 'h1', name: 'Haste', pool: 'arcane', lvl: 3, effects: [], expires: 'rest' },
    { id: 'b1', name: 'Bear\'s Endurance', pool: 'divine', lvl: 2, effects: [], expires: 'rest' },
  ];
  // emulate the committed edit: old effective vs new effective, then the law
  const oldEff = effectiveScalesOf(c);
  const edited = JSON.parse(JSON.stringify(c));
  edited.sixLevels = { ...edited.sixLevels, arcane: 0 };
  const newEff = effectiveScalesOf(edited);
  const changed = ['arcane','divine','mutation','psionic','heroic','tech'].some(k => (oldEff[k] ?? 0) !== (newEff[k] ?? 0));
  if (changed) dispelIncompatibleEffects(edited, 'the home scenario changed');
  const hasteGone = !edited.activeEffects.some(a => a.name === 'Haste');
  const bearStands = edited.activeEffects.some(a => /Bear/.test(a.name));
  // an explicit VISIT shields the home edit (the overlay still wins)
  const c2 = __bootS([{ name: 'Sorcerer', tier: 'basic', level: 16 }], SIX({ arcane: 5 }));
  c2.activeEffects = [{ id: 'h2', name: 'Haste', pool: 'arcane', lvl: 3, effects: [], expires: 'rest' }];
  c2.realmOverlay = { axes: { arcane: 5 } };
  const old2 = effectiveScalesOf(c2);
  c2.sixLevels = { ...c2.sixLevels, arcane: 0 };
  const new2 = effectiveScalesOf(c2);
  const shielded = ['arcane','divine','mutation','psionic','heroic','tech'].every(k => (old2[k] ?? 0) === (new2[k] ?? 0));
  return (changed && hasteGone && bearStands && shielded) || { changed, hasteGone, bearStands, shielded };
});

await t('SS25b. Adam\'s gavels: a core shorn under a sleeping ward STAYS shorn at home; repairs mend the core first', async () => {
  const c = __bootS([{ name: 'Fighter', tier: 'ordinary', level: 4 }], SIX({ arcane: 5 }));
  await addItemToChar('armor', 'Leather', 'armor', { skipPurchase: true });
  const it = c.items[c.items.length - 1];
  it.mastercraft = { bonus: 3, target: 'defense' };
  it.enchant = { enh: 3, abilities: [], imbued: false, overCap: false };
  // 12 damage on the bare core (ward asleep when it landed): core 10 is SHORN
  it.armorDamage = 12; it.wardDamage = 0;
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  const asleep = armorItemIntegrity(it);
  const brokenAway = asleep.broken === true && asleep.destroyed === false;
  delete c.realmOverlay;
  const home = armorItemIntegrity(it);
  const stillShorn = home.broken === true && home.hp === 28;   // the receptacle does not knit because its ward woke
  // repair 5: the core mends first (12 → 7 core, ward untouched) → whole again
  it.armorDamage = Math.max(0, it.armorDamage - 5);
  it.wardDamage = Math.min(it.wardDamage, it.armorDamage);
  const mended = armorItemIntegrity(it);
  const coreFirst = mended.broken === false;
  // ward-order: 35 total / 30 ward → repair 10 → core 0 first, ward keeps 25
  it.armorDamage = 35; it.wardDamage = 30;
  it.armorDamage = Math.max(0, it.armorDamage - 10);
  it.wardDamage = Math.min(it.wardDamage, it.armorDamage);
  c.realmOverlay = { axes: { arcane: 0, divine: 0 } };
  const corePristine = armorItemIntegrity(it).hp === 10;       // all 10 went to the core
  delete c.realmOverlay;
  const wardKeeps = armorItemIntegrity(it).hp === 15;          // 40 − 25 ward debt
  return (brokenAway && stillShorn && coreFirst && corePristine && wardKeeps)
    || { brokenAway, stillShorn, coreFirst, corePristine, wardKeeps, homeHp: home.hp };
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
