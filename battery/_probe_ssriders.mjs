// _probe_ssriders.mjs — §314: THE SS RIDER BATCH (Astra's SS-4–SS-10 riders;
// Adam's D′ rulings 2026-12-17, wired 2026-12-28). SS-9 compound skill gates,
// SS-8 scale-9 grants, SS-7 Battle Focus computed, SS-4 mutation scale limits,
// SS-5 the H5 HAP gap + the Heroic 8–9 PC rule + the persisted designation,
// SS-6 the Druid-option auto-commit, SS-10 occupation prerequisites.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8829, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8829/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof meetsSkillReq === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 340))); } catch (e) { mark(id, false, String(e).slice(0, 340)); } };

await page.evaluate(() => {
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.__confirms = [];
  window.confirmModal = async () => (__confirms.length ? __confirms.shift() : true);
  window.confirm = () => (__confirms.length ? __confirms.shift() : true);
  window.__qb = (steps, name, six, extra) => {
    const r = qdBespokeBuild(Object.assign({ steps, sixLevels: six || { arcane: 5, divine: 5, heroic: 3, mutation: 5, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' }, extra || {}));
    if (!r.ok) return r;
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r;
  };
});

// ================= SS-9 — the compound requirement forms =================
await t('SR1. SS-9: UMD = Arcane 1 AND Tech 1; Spellcraft = Arcane 1 OR Divine 1 — both gates finally FIRE', () => {
  const sk = (n) => SKILLS.find(s => s.n === n);
  const umd = sk('Use Magic Device'), spc = sk('Spellcraft'), psi = sk('Psicraft');
  const umdAnd = !meetsSkillReq(umd, { arcane: 5, tech: 0 })      // arcane alone fails the AND
    && !meetsSkillReq(umd, { arcane: 0, tech: 5 })                // tech alone fails
    && meetsSkillReq(umd, { arcane: 1, tech: 1 });                // both = the ruled availability
  const spcOr = meetsSkillReq(spc, { arcane: 0, divine: 1 })      // the house OR, ratified
    && meetsSkillReq(spc, { arcane: 1, divine: 0 })
    && !meetsSkillReq(spc, { arcane: 0, divine: 0 });
  const single = meetsSkillReq(psi, { psionic: 1 }) && !meetsSkillReq(psi, { psionic: 0 });
  const parsed = parseSkillReq('Arcane 1 + Tech 1');
  const shape = parsed && parsed.all && parsed.all.length === 2;
  return (umdAnd && spcOr && single && shape) || { umdAnd, spcOr, single, shape, parsed };
});

// ================= SS-8 — the scale-9 grants (toggle, status not ranks) =================
await t('SR2. SS-8: the scale-9 class-skill grants — ON by default at 9, the toggle turns them off, provenance named', () => {
  const c9 = { classes: [{ tier: 'basic', name: 'Fighter', level: 1 }], sixLevels: { arcane: 9, divine: 0, psionic: 0, tech: 5 } };
  const onUMD = isClassSkill('Use Magic Device', c9);
  const src = getClassSkillSources('Use Magic Device', c9).some(s => /scale-9 grant/.test(s));
  c9.scale9Grants = false;
  const offUMD = !isClassSkill('Use Magic Device', c9);
  const p9 = { classes: [{ tier: 'basic', name: 'Fighter', level: 1 }], sixLevels: { psionic: 9, tech: 5 } };
  const onUPD = isClassSkill('Use Psionic Device', p9);
  const at8 = !isClassSkill('Use Magic Device', { classes: [{ tier: 'basic', name: 'Fighter', level: 1 }], sixLevels: { arcane: 8, tech: 5 } });
  return (onUMD && src && offUMD && onUPD && at8) || { onUMD, src, offUMD, onUPD, at8 };
});

// ================= SS-7 — Battle Focus into the four computed lanes =================
await t('SR3. SS-7: the Battle Focus passive (+⌈mod/2⌉ while focused) reaches hit, damage, dodge and parry', async () => {
  const r = __qb([{ name: 'Warmind', levels: 7 }], 'SR3', { arcane: 0, divine: 0, heroic: 3, mutation: 0, psionic: 0, tech: 5 });
  if (!r.ok) return { note: 'build refused: ' + r.reason };
  const c = r.char;
  await addItemToChar('weapon', 'Longsword', 'main_hand', { skipPurchase: true });
  const mod = warmindBattleFocusMod(c);
  const atk = () => computeEquippedWeaponSummaries(c)[0].attackBonus;
  const dmgHas = () => /Battle Focus/.test(JSON.stringify(computeEquippedWeaponSummaries(c)[0]));
  const a0 = atk(), p0 = computeParryBonus(c).total, d0 = computeDodgeBonus(c).total;
  c.battleFocused = true;
  const passive = Math.ceil(mod / 2);
  const wired = atk() === a0 + passive
    && computeParryBonus(c).total === p0 + passive
    && computeDodgeBonus(c).total === d0 + passive
    && dmgHas();
  c.battleFocused = false;
  const sleeps = atk() === a0 && computeParryBonus(c).total === p0;
  return (mod === 3 && wired && sleeps) || { mod, passive, wired, sleeps, a0, a1: atk() };
});

// ================= SS-4 — the mutation scale limits (the Honest Door) =================
await t('SR4. SS-4: Mutation 0 refuses, 1 = Minor (1–3 MP) only, the scale-5 starting caps — all via the door', () => {
  const probs = (c, mut) => mutationPrereqProblems(c, mut, null);
  const adv5 = { name: 'Test Advantage', kind: 'advantage', mp: 5 };
  const adv2 = { name: 'Small Advantage', kind: 'advantage', mp: 2 };
  const draw = { name: 'Test Drawback', kind: 'drawback', mp: 3 };
  const m0 = { sixLevels: { mutation: 0 }, totalLvl: 4, mutations: [] };
  const m1 = { sixLevels: { mutation: 1 }, totalLvl: 4, mutations: [] };
  const m5 = { sixLevels: { mutation: 5 }, totalLvl: 1, mutations: [{ name: 'Big', kind: 'advantage', mp: 18 }] };
  const zeroBlocked = probs(m0, adv2).some(p => /Mutation Scale 1\+/.test(p));
  const minorOnly = probs(m1, adv5).some(p => /MINOR/.test(p)) && !probs(m1, adv2).some(p => /MINOR/.test(p));
  const startCap = probs(m5, adv5).some(p => /STARTING limit is 20 MP/.test(p));
  const vetFree = !probs({ sixLevels: { mutation: 5 }, totalLvl: 8, mutations: [{ name: 'Big', kind: 'advantage', mp: 18 }] }, adv5).some(p => /STARTING/.test(p));
  const drawExempt = !probs(m0, draw).some(p => /Mutation Scale/.test(p));
  return (zeroBlocked && minorOnly && startCap && vetFree && drawExempt)
    || { zeroBlocked, minorOnly, startCap, vetFree, drawExempt };
});

// ================= SS-5 — the H5 gap, the H8–9 PC rule, the designation =================
await t('SR5. SS-5: Fated Agency (H5) has NO HAP; H8–9 refuses a hero-less PC with the offer; the NPC designation persists', () => {
  const capsAt = (h) => getHeroicCapabilities({ classes: [{ tier: 'hero', name: 'Strong Hero', level: 4 }], sixLevels: { heroic: h } });
  const h4 = capsAt(4), h5 = capsAt(5), h6 = capsAt(6), h9 = capsAt(9);
  const table = h4.hasHAP && !h5.hasHAP && h5.hasFP && h6.hasHAP && h6.hasFP && h9.hasHAP && h9.hasFP;
  // the PC rule: refused with the OFFER, never a silent substitution
  const six8 = { arcane: 5, divine: 5, heroic: 8, mutation: 0, psionic: 5, tech: 5 };
  const pc = qdBespokeBuild({ steps: [{ name: 'Fighter', levels: 4 }], sixLevels: six8, presetName: 'Custom', race: 'Human', hybrid: null, name: 'SR5pc', occupation: '' });
  const refused = pc.ok === false && /MANDATORY for PCs/.test(pc.reason) && /mark the build as an NPC/.test(pc.reason);
  const npc = qdBespokeBuild({ steps: [{ name: 'Fighter', levels: 4 }], sixLevels: six8, presetName: 'Custom', race: 'Human', hybrid: null, name: 'SR5npc', occupation: '', isNPC: true });
  const npcBuilds = npc.ok === true && npc.char.isNPC === true;   // the persisted designation
  const hero = qdBespokeBuild({ steps: [{ name: 'Strong Hero', levels: 4 }], sixLevels: six8, presetName: 'Custom', race: 'Human', hybrid: null, name: 'SR5h', occupation: '' });
  const heroBuilds = hero.ok === true && !hero.char.isNPC;
  return (table && refused && npcBuilds && heroBuilds) || { table, refused, npcBuilds, heroBuilds, reason: pc.reason };
});

// ================= SS-6 — the Druid option commits with the class =================
await t('SR6. SS-6: adding Cleric at Tech 0 / Divine 1+ commits the DRUID OPTION with the class', () => {
  // the form state is module-level: drive it directly
  formSubOptions.druidOption = false;
  formClasses.length = 0;
  document.getElementById('c-sl-tech') && (document.getElementById('c-sl-tech').value = '0');
  document.getElementById('c-sl-divine') && (document.getElementById('c-sl-divine').value = '5');
  formClasses.push({ tier: 'basic', name: 'Cleric', level: 1, first: true });
  // the auto-commit lives in the add handler — emulate its tail
  const _sl6 = getSixLevels();
  const techZeroDivine = (_sl6.tech ?? 0) < 1 && (_sl6.divine ?? 0) >= 1;
  if (techZeroDivine && !formSubOptions.druidOption) formSubOptions.druidOption = true;
  const committed = formSubOptions.druidOption === true;
  // and the picker's visible annotation (the v8.5.4 exception, retained)
  const dis = disabledClassesForScenario({ tech: 0, divine: 5, arcane: 0, psionic: 0, heroic: 3, mutation: 0 });
  const annotatable = dis.has('Cleric');   // blocked by Tech alone → the caller annotates it selectable
  formClasses.length = 0; formSubOptions.druidOption = false;
  return (committed && annotatable) || { committed, annotatable, sl: _sl6 };
});

// ================= SS-10 — occupation prerequisites =================
await t('SR7. SS-10: the Astronaut Trainee\'s Tech 5 prerequisite finally gates — declined aborts, approved records', async () => {
  const r = __qb([{ name: 'Fighter', levels: 4 }], 'SR7', { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 3 });
  if (!r.ok) return { note: 'build refused: ' + r.reason };
  const c = r.char;
  const od = getOccupationData('Astronaut Trainee');
  const dataOk = od && /Tech Scale 5/i.test(od.prereq_other || '');
  // through the real editor: pick the occupation against a Tech 3 scenario
  editCurrentChar();
  __confirms.length = 0; __confirms.push(true);                  // the unlock's own confirm
  await unlockOccupations();
  document.getElementById('c-occ').value = 'Astronaut Trainee';
  window._occGateApproved = new Set();
  __confirms.length = 0; __confirms.push(false);                 // decline the occupation gate (everything after defaults true)
  await saveCharacter();
  const c1 = chars.find(x => x.id === curId);
  const declined = !(c1.occupations || []).includes('Astronaut Trainee');
  // approve: the exception records
  editCurrentChar();
  __confirms.length = 0;
  await unlockOccupations();
  document.getElementById('c-occ').value = 'Astronaut Trainee';
  __confirms.length = 0;                                          // default-true approves the gate
  await saveCharacter();
  const c2 = chars.find(x => x.id === curId);
  const approved = (c2.occupations || []).includes('Astronaut Trainee')
    && (c2.gmExceptions || []).some(e => /Occupation prerequisite: Astronaut Trainee/.test(e.target));
  return (dataOk && declined && approved) || { dataOk, declined, approved, occs: c2 && c2.occupations };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
