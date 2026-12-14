// §292 v9.22.0 THE PILOT'S DIVIDENDS — targeted probe.
// 1-4  Wmd recode data truths (counts, both-lists records, 724, Animal Messenger)
// 5-6  Warmind routes ride 'Wmd'; War-domain Cleric reaches Metaphysical Weapon (the fixed defect)
// 7-9  key-score gate: gated flag, no false amber, gateScore surfaces
// 10   D4 designation hook: advfeed classChoice overrides auto-best
import { openCG } from './_oracle_lib.mjs';

const { browser, page } = await openCG();
let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

const r = await page.evaluate(() => {
  const out = {};
  const by = n => SPELLS_DB.filter(s => s.name === n);
  const rows = cls => SPELLS_DB.reduce((n, s) => n + (s.levels || []).filter(l => l.cls === cls).length, 0);
  out.wmdRows = rows('Wmd'); out.warRows = rows('War');
  const wf = by('Whitefire')[0], mw = by('Metaphysical Weapon')[0];
  out.whitefire = wf && JSON.stringify(wf.levels);
  out.metaweap = mw && JSON.stringify(mw.levels);
  const sow = by('Symbol of Weakness')[0];
  out.sow = sow && JSON.stringify(sow.levels);
  out.animMsg = (by('Animal Messenger')[0] || {}).power_points;
  const vigor = by('Vigor')[0];
  out.vigor = vigor && JSON.stringify((vigor.levels || []).filter(l => l.cls === 'Wmd' || l.cls === 'War'));

  // Warmind 5, WIS 16: Vigor (Wmd 1) routes through the psionic pool, ungated
  const wm = __oracleChar({ classes: [{ name: 'Warmind', level: 5 }], attrs: [14, 10, 12, 10, 16, 8] });
  const wmPools = getCasterPoolsInfo(wm);
  out.wmGate = wmPools.psionic && wmPools.psionic.gateScore;
  const vOpts = spellPoolOptions(vigor, wmPools);
  out.wmVigor = JSON.stringify(vOpts.map(o => ({ pool: o.pool, token: o.token, lvl: o.lvl, gated: !!o.gated })));

  // War-domain Cleric 9, WIS 16: Metaphysical Weapon reachable via divine 'War' (the retired heuristic blocked it)
  const cl = __oracleChar({ classes: [{ name: 'Cleric', level: 9 }], attrs: [10, 10, 12, 10, 16, 8], clericDomains: ['War'] });
  const clPools = getCasterPoolsInfo(cl);
  const mwOpts = spellPoolOptions(mw, clPools);
  out.clMW = JSON.stringify(mwOpts.map(o => ({ pool: o.pool, token: o.token, lvl: o.lvl })));
  const wfOpts = spellPoolOptions(wf, clPools);
  out.clWF = JSON.stringify(wfOpts.map(o => ({ pool: o.pool, token: o.token, lvl: o.lvl })));

  // Key-score gate: Psion 9 with INT 12 — level ≤ 2 ungated, level > 2 gated
  const ps = __oracleChar({ classes: [{ name: 'Psion', level: 9 }], attrs: [10, 10, 12, 12, 10, 8] });
  const psPools = getCasterPoolsInfo(ps);
  out.psGate = psPools.psionic && psPools.psionic.gateScore;
  const crush = by('Psychic Crush')[0] || by('Psionic Blast')[0];
  out.crushName = crush && crush.name;
  const cOpts = crush ? spellPoolOptions(crush, psPools) : [];
  out.psHigh = JSON.stringify(cOpts.map(o => ({ token: o.token, lvl: o.lvl, gated: !!o.gated })));
  const lowP = by('Vigor')[0];
  const lOpts = spellPoolOptions(lowP, psPools).filter(o => o.pool === 'psionic');
  out.psLow = JSON.stringify(lOpts.map(o => ({ token: o.token, lvl: o.lvl, gated: !!o.gated })));

  // Smart Psion INT 18: a level-4 power is ungated
  const ps2 = __oracleChar({ classes: [{ name: 'Psion', level: 9 }], attrs: [10, 10, 12, 18, 10, 8] });
  const ps2Pools = getCasterPoolsInfo(ps2);
  const dd = by('Death Urge')[0] || by('Dominate Being')[0] || crush;
  const dOpts = dd ? spellPoolOptions(dd, ps2Pools).filter(o => o.pool === 'psionic' && o.lvl === 4) : [];
  out.ps2L4 = JSON.stringify(dOpts.map(o => ({ token: o.token, lvl: o.lvl, gated: !!o.gated })));

  // D4 designation: Psion 3 / Wilder 5 / Cerebremancer 2 — auto-best feeds Wilder; advfeed flips to Psion
  const mk = (choices) => __oracleChar({ classes: [{ name: 'Psion', level: 3 }, { name: 'Wilder', level: 5 }, { name: 'Cerebremancer', level: 2, tier: 'prestige' }], attrs: [10, 10, 12, 16, 10, 16], classChoices: choices });
  const auto = computeCasterStats(mk(undefined)).psionic;
  const fedAuto = (auto.contributors || []).find(x => x._isAdvancer)?._advancesFeeder;
  const desg = computeCasterStats(mk({ 'advfeed_Cerebremancer_psionic': 'Psion' })).psionic;
  const fedDesg = (desg.contributors || []).find(x => x._isAdvancer)?._advancesFeeder;
  const psionCtr = (desg.contributors || []).find(x => x.class === 'Psion');
  out.feed = { fedAuto, fedDesg, psionAdv: psionCtr && psionCtr._advancedBy };

  // §293 (Adam's ladder ruling, 2026-12-14): annotated printed PP → the
  // ladder prices every route by its own level.
  const hyp = by('Hypercognition')[0], sote = by('Strength of the Enemy')[0];
  out.costs = {
    hypPrinted: hyp && hyp.power_points, hypTech9: powerCastCost(hyp, 9, null), hypSeer8: powerCastCost(hyp, 8, null),
    sotePrinted: sote && sote.power_points, soteStr3: powerCastCost(sote, 3, null), soteWmd2: powerCastCost(sote, 2, null),
  };
  return out;
});

ck('1. Wmd rows = 101 (101 + 9 War = the original 110)', r.wmdRows === 101, `got ${r.wmdRows}`);
ck('2. War rows = 9 (the printed domain list)', r.warRows === 9, `got ${r.warRows}`);
ck('3. Whitefire & Metaphysical Weapon carry one of each', r.whitefire.includes('"Wmd"') && r.whitefire.includes('"War"') && r.metaweap.includes('"Wmd"') && r.metaweap.includes('"War"'), `WF ${r.whitefire}`);
ck('4. SoW 724 fixed + Animal Messenger pp 3', r.sow === '[{"cls":"Clr","lvl":7},{"cls":"Sor/Wiz","lvl":7}]' && r.animMsg === '3', `${r.sow} | pp ${r.animMsg}`);
ck('5. Warmind reaches Vigor via Wmd, ungated', r.wmVigor.includes('"token":"Wmd"') && !r.wmVigor.includes('"gated":true'), `${r.wmVigor} (gateScore ${r.wmGate})`);
ck('6. War-domain Cleric reaches Metaphysical Weapon AND Whitefire (divine War)', r.clMW.includes('"pool":"divine"') && r.clMW.includes('"token":"War"') && r.clWF.includes('"pool":"divine"'), `MW ${r.clMW} | WF ${r.clWF}`);
ck('7. INT-12 Psion: high-level power gated', r.psHigh.includes('"gated":true'), `${r.crushName}: ${r.psHigh} (gate ${r.psGate})`);
ck('8. INT-12 Psion: level-1 power ungated', r.psLow.includes('"gated":false') && !r.psLow.includes('"gated":true'), r.psLow);
ck('9. INT-18 Psion: level-4 ungated (no false amber)', !r.ps2L4.includes('"gated":true'), r.ps2L4);
ck('10. advfeed designation flips the fed class (auto=Wilder → designated=Psion)', r.feed.fedAuto === 'Wilder' && r.feed.fedDesg === 'Psion' && (r.feed.psionAdv || 0) === 2, JSON.stringify(r.feed));

ck('11. Hypercognition ladders per route (Technology 9 → 17, Seer 8 → 15)', r.costs.hypTech9 === 17 && r.costs.hypSeer8 === 15, `printed "${r.costs.hypPrinted}" → 9:${r.costs.hypTech9} 8:${r.costs.hypSeer8}`);
ck('12. Strength of the Enemy ladders per route (Strength 3 → 5, Wmd 2 → 3)', r.costs.soteStr3 === 5 && r.costs.soteWmd2 === 3, `printed "${r.costs.sotePrinted}" → 3:${r.costs.soteStr3} 2:${r.costs.soteWmd2}`);

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
