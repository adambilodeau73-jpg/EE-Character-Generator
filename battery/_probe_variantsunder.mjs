// §295 v9.23.1 THE VARIANT SUNDERING — targeted probe.
// Astra's H1 acceptance criteria (communiqué 2026-12-16): variant-first
// identity, collision-proof keys, snapshot-on-character, legacy intact.
import { openCG } from './_oracle_lib.mjs';

const { browser, page } = await openCG();
let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

const r = await page.evaluate(() => {
  const out = {};
  const DEVA = { seed: 'ee-creature', from: 'probe', fam: 'Angel', label: 'Astral Deva', size: 'Medium', type: 'Outsider',
    hit_dice: '12d8+48 (102 hp)', attributes: 'Str 22, Dex 18, Con 18, Int 18, Wis 18, Cha 20',
    level_adjustment: '+12', advancement: '13-18 HD (Medium)', touch_full_ac_t_ac: '14 touch, +14 natural' };
  const PLANETAR = { ...DEVA, label: 'Planetar', hit_dice: '14d8+70 (133 hp)',
    attributes: 'Str 24, Dex 19, Con 20, Int 22, Wis 22, Cha 22', level_adjustment: '—', advancement: '15-21 HD (Large)', size: 'Large' };

  chars.length = 0;

  // H1a — Deva then Planetar: both keep their own adjustments.
  importCreatureSeed(DEVA);
  const deva = chars[chars.length - 1];
  importCreatureSeed(PLANETAR);
  const plan = chars[chars.length - 1];
  out.devaRace = deva.race; out.planRace = plan.race;
  out.devaLA = raceEclOf(deva); out.planLA = raceEclOf(plan);
  out.devaECL = (deva.totalLvl || 0) + raceEclOf(deva);
  out.planECL = (plan.totalLvl || 0) + raceEclOf(plan);

  // H1a reverse order, clean slate.
  chars.length = 0;
  importCreatureSeed(PLANETAR); const plan2 = chars[chars.length - 1];
  importCreatureSeed(DEVA); const deva2 = chars[chars.length - 1];
  out.revDevaECL = (deva2.totalLvl || 0) + raceEclOf(deva2);
  out.revPlanECL = (plan2.totalLvl || 0) + raceEclOf(plan2);

  // H1c — same variant twice with different advancement plans. Progression
  // tables are identical through 20 HD (buildMonstrousClass floors n at 20),
  // so same-def imports SHARE the key (harmless — level rides the class
  // entry); a plan past 20 HD produces a differing def and MUST get a
  // discriminated key.
  chars.length = 0;
  importCreatureSeed(DEVA); const a1 = chars[chars.length - 1];
  importCreatureSeed({ ...DEVA, hdPlan: 30 }); const a2 = chars[chars.length - 1];
  out.h1cNames = [a1.classes[0] && a1.classes[0].name, a2.classes[0] && a2.classes[0].name];
  out.h1cDistinct = out.h1cNames[0] !== out.h1cNames[1];
  out.h1cLvls = [a1.classes[0] && a1.classes[0].level, a2.classes[0] && a2.classes[0].level];
  // the first Deva's def still runs to exactly 20 rows (untouched by the 30-HD twin)
  out.h1cA1Rows = (MONSTROUS_CLASSES[out.h1cNames[0]] || { bab: [] }).bab.length;
  out.h1cA2Rows = (MONSTROUS_CLASSES[out.h1cNames[1]] || { bab: [] }).bab.length;
  // and a same-def reimport shares the key (dedupe, no discriminator spam)
  importCreatureSeed(DEVA); const a3 = chars[chars.length - 1];
  out.h1cShared = a3.classes[0] && a3.classes[0].name === out.h1cNames[0] && a3.race === a1.race;
  out.h1aStill = (a1.totalLvl || 0) + raceEclOf(a1);  // first Deva still ECL 24 after the planned twin

  // H1b — an exported hero reconstructs defs in a "clean profile" (registry wiped).
  const copy = JSON.parse(JSON.stringify(a1));
  delete RACES[copy.race];
  if (copy._monstrous && copy._monstrous.clsName) delete MONSTROUS_CLASSES[copy._monstrous.clsName];
  out.h1bGone = raceEclOf(copy) === 0;
  ensureMonstrousDefs(copy);
  out.h1bBack = raceEclOf(copy) === 12 && !!MONSTROUS_CLASSES[copy._monstrous.clsName];

  // H1d — a legacy family-keyed save is never silently remapped or overwritten.
  RACES['Angel (Monstrous)'] = { adj: {}, ecl: 12, notes: 'legacy' };
  const legacy = { id: 'legacy-1', race: 'Angel (Monstrous)', classes: [], totalLvl: 12 };
  importCreatureSeed(PLANETAR);
  out.h1dLegacyLA = raceEclOf(legacy);
  out.h1dKeyIntact = JSON.stringify(RACES['Angel (Monstrous)']).includes('legacy');

  // ---- v9.23.2 (Astra's verification letter) ----
  // 8. The Wyrmling ambiguity: family+variant naming keeps a Black and a
  // Blue Wyrmling apart from the seed path onward.
  chars.length = 0;
  const BLACKW = { seed: 'ee-creature', fam: 'Black Dragon', label: 'Wyrmling', size: 'Tiny', type: 'Dragon',
    hit_dice: '4d12+4 (30 hp)', attributes: 'Str 11, Dex 10, Con 13, Int 8, Wis 11, Cha 8', level_adjustment: '+3', advancement: '5-6 HD' };
  const BLUEW = { seed: 'ee-creature', fam: 'Blue Dragon', label: 'Wyrmling', size: 'Small', type: 'Dragon',
    hit_dice: '6d12+6 (45 hp)', attributes: 'Str 13, Dex 10, Con 13, Int 10, Wis 11, Cha 10', level_adjustment: '+4', advancement: '7-8 HD' };
  importCreatureSeed(BLACKW); const bk = chars[chars.length - 1];
  importCreatureSeed(BLUEW); const bl = chars[chars.length - 1];
  out.wyrmNames = [bk.race, bl.race];
  out.wyrmECLs = [(bk.totalLvl || 0) + raceEclOf(bk), (bl.totalLvl || 0) + raceEclOf(bl)];

  // 9. The cross-profile hero-import collision: two heroes carrying the SAME
  // legacy key with DIFFERING defs (v9.23.1-era exports) — ensureMonstrousDefs
  // must re-key the later one and keep both ECLs, both orders.
  const mkLegacy = (id, la, hd) => ({
    id, name: 'Legacy-' + id, race: 'Wyrmling (Monstrous)', racialApplied: 'Wyrmling (Monstrous)',
    attrs: [11, 10, 13, 8, 11, 8], totalLvl: hd,
    classes: [{ tier: 'monstrous', name: 'Monstrous: Wyrmling (Dragon)', level: hd, first: true }],
    _monstrous: { raceName: 'Wyrmling (Monstrous)', raceDef: { adj: {}, ecl: la, notes: 'x' + la },
      clsName: 'Monstrous: Wyrmling (Dragon)', clsDef: { attr: 'STR', hd: 12, monster: true, mark: la } } });
  const run = (first, second) => {
    chars.length = 0; delete RACES['Wyrmling (Monstrous)']; delete MONSTROUS_CLASSES['Monstrous: Wyrmling (Dragon)'];
    const a = mkLegacy(first.id, first.la, first.hd), b = mkLegacy(second.id, second.la, second.hd);
    chars.push(a); ensureMonstrousDefs(a);
    chars.push(b); ensureMonstrousDefs(b);
    // boot idempotence: a second sweep changes nothing further
    const again = [ensureMonstrousDefs(a), ensureMonstrousDefs(b)];
    return { ecls: [(a.totalLvl || 0) + raceEclOf(a), (b.totalLvl || 0) + raceEclOf(b)], keys: [a.race, b.race], stable: again.every(x => x === false) };
  };
  out.cross1 = run({ id: 'blk1', la: 3, hd: 4 }, { id: 'blu1', la: 4, hd: 6 });   // expect 7, 10
  out.cross2 = run({ id: 'blu2', la: 4, hd: 6 }, { id: 'blk2', la: 3, hd: 4 });   // expect 10, 7

  chars.length = 0; save();
  return out;
});

ck('1. H1a: Deva ECL 24 / Planetar ECL 14 after sequential imports', r.devaECL === 24 && r.planECL === 14, `deva ${r.devaECL} (LA ${r.devaLA}), planetar ${r.planECL} (LA ${r.planLA})`);
ck('2. H1a: distinct race keys (variant-first identity)', r.devaRace !== r.planRace && r.devaRace.includes('Astral Deva'), `${r.devaRace} | ${r.planRace}`);
ck('3. H1a reverse order holds', r.revDevaECL === 24 && r.revPlanECL === 14, `deva ${r.revDevaECL}, planetar ${r.revPlanECL}`);
ck('4. H1c: plan-dependent class defs isolated (30-HD plan gets its own key; first def keeps 20 rows; same-def reimport shares)', r.h1cDistinct === true && r.h1cLvls[0] === 12 && r.h1cLvls[1] === 30 && r.h1cA1Rows === 20 && r.h1cA2Rows === 30 && r.h1cShared === true, `${JSON.stringify(r.h1cNames)} lvls ${JSON.stringify(r.h1cLvls)} rows ${r.h1cA1Rows}/${r.h1cA2Rows} shared=${r.h1cShared}`);
ck('5. H1c: the first Deva is untouched by the planned twin', r.h1aStill === 24, `ECL ${r.h1aStill}`);
ck('6. H1b: snapshot reconstructs defs without the source registry', r.h1bGone === true && r.h1bBack === true, `wiped=${r.h1bGone}, restored=${r.h1bBack}`);
ck('7. H1d: legacy family-keyed save intact after a new import', r.h1dLegacyLA === 12 && r.h1dKeyIntact === true, `legacy LA ${r.h1dLegacyLA}`);

ck('8. Wyrmling ambiguity: family+variant naming separates the dragons at the seed', r.wyrmNames[0] !== r.wyrmNames[1] && r.wyrmNames[0].includes('Black Dragon') && r.wyrmECLs[0] === 7 && r.wyrmECLs[1] === 10, `${JSON.stringify(r.wyrmNames)} ECLs ${JSON.stringify(r.wyrmECLs)}`);
ck('9. cross-profile legacy collision: Black then Blue hold 7/10, keys diverge, re-sweep stable', r.cross1.ecls[0] === 7 && r.cross1.ecls[1] === 10 && r.cross1.keys[0] !== r.cross1.keys[1] && r.cross1.stable === true, `ECLs ${JSON.stringify(r.cross1.ecls)} keys ${JSON.stringify(r.cross1.keys)}`);
ck('10. reverse order holds too (10/7)', r.cross2.ecls[0] === 10 && r.cross2.ecls[1] === 7 && r.cross2.keys[0] !== r.cross2.keys[1] && r.cross2.stable === true, `ECLs ${JSON.stringify(r.cross2.ecls)}`);

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
