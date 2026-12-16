// _probe_boundary.mjs — §297: Astra's boundary study, rows B1–B4 + QB1
// (Adam: "fix per the docket", 2026-12-16). Written FAILING-FIRST per her
// method: the expected values are the printed rows (GMG, verified against
// the 2026-11-25 Word masters), with the Theurges and Elocater as controls.
import { openCG } from './_oracle_lib.mjs';

const { browser, page } = await openCG();
let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

const r = await page.evaluate(() => {
  const out = {};
  const A = [10, 10, 12, 16, 16, 16];
  const mk = (classes, choices) => __oracleChar({ classes, attrs: A, ...(choices ? { classChoices: choices } : {}) });
  const cs = (c) => computeCasterStats(c);

  // B1 — Artificer Improved Capability advances the feeder at 1/3/5.
  const art4 = cs(mk([{ name: 'Wizard', level: 8 }, { name: 'Artificer', level: 4, tier: 'prestige' }]));
  const art5 = cs(mk([{ name: 'Wizard', level: 8 }, { name: 'Artificer', level: 5, tier: 'prestige' }]));
  out.b1a = art4.arcane && art4.arcane.ppBase;   // rows 8+2 grants = 10 → 74
  out.b1b = art5.arcane && art5.arcane.ppBase;   // rows 8+3 grants = 11 → 90
  // multi-feeder designation per the printed per-grant choice
  const artSplit = cs(mk([{ name: 'Wizard', level: 4 }, { name: 'Psion', level: 4 }, { name: 'Artificer', level: 5, tier: 'prestige' }],
    { 'art_ic_1': 'Psionic', 'art_ic_3': 'Arcane', 'art_ic_5': 'Arcane' }));
  out.b1c = [artSplit.arcane && artSplit.arcane.ppBase, artSplit.psionic && artSplit.psionic.ppBase];  // Wizard row 6 = 26, Psion row 5 = 25

  // B2 — the Tricksters' seventh advance at 10 (Consummate), CL = char level.
  const at9 = cs(mk([{ name: 'Rogue', level: 1, tier: 'advanced' }, { name: 'Wizard', level: 8 }, { name: 'Arcane Trickster', level: 9, tier: 'prestige' }]));
  const at10 = cs(mk([{ name: 'Rogue', level: 1, tier: 'advanced' }, { name: 'Wizard', level: 8 }, { name: 'Arcane Trickster', level: 10, tier: 'prestige' }]));
  out.b2a = [at9.arcane.ppBase, at9.arcane.cl];     // 154 (row 14), CL 14
  out.b2b = [at10.arcane.ppBase, at10.arcane.cl];   // 178 (row 15), CL 19
  const pt10 = cs(mk([{ name: 'Rogue', level: 1, tier: 'advanced' }, { name: 'Psion', level: 8 }, { name: 'Psychic Trickster', level: 10, tier: 'prestige' }]));
  out.b2c = [pt10.psionic.ppBase, pt10.psionic.cl]; // 195 (row 15), ML 19

  // B3 — Soulstalker's printed schedule 3,4,6,7,9,10.
  const ss9 = cs(mk([{ name: 'Psion', level: 8 }, { name: 'Soulstalker', level: 9, tier: 'prestige' }]));
  const ss10 = cs(mk([{ name: 'Psion', level: 8 }, { name: 'Soulstalker', level: 10, tier: 'prestige' }]));
  out.b3 = [ss9.psionic.ppBase, ss10.psionic.ppBase];  // 147 (row 13), 170 (row 14)

  // B4 — Guildmember Fort per the 2026-11-25 master: 0,0,1,1,1,2,2,2,3,3.
  const gmFort = (variant, lvl) => computeStatsFromClasses([{ tier: 'prestige', name: variant, level: lvl }], 10, 0, 0).fort;
  out.b4 = [gmFort('Guildmember (Magic)', 9), gmFort('Guildmember (Magic)', 10), gmFort('Guildmember (Psionic)', 9), gmFort('Guildmember (Psionic)', 10)];  // all 3

  // Controls — must stay green before AND after the wires.
  const thg = cs(mk([{ name: 'Wizard', level: 3 }, { name: 'Psion', level: 3 }, { name: 'Psychic Theurge', level: 10, tier: 'prestige' }]));
  out.ctrlThg = [thg.arcane.ppBase, thg.psionic.ppBase, thg.arcane.cl, thg.psionic.cl];  // 130, 147, 16, 16
  const elo = cs(mk([{ name: 'Psion', level: 8 }, { name: 'Elocater', level: 10, tier: 'prestige' }]));
  out.ctrlElo = elo.psionic.ppBase;  // 195 (row 15: 8 + 7 advances)

  // QB1 — the quickdraw level field refuses out-of-range input instead of
  // silently clamping (the helper the wire introduces).
  out.qb1 = (typeof _qdLevelCheck === 'function')
    ? [_qdLevelCheck('21').ok, _qdLevelCheck('0').ok, _qdLevelCheck('').ok, _qdLevelCheck('20').ok, _qdLevelCheck('12.5').ok]
    : null;
  return out;
});

ck('B1a. Artificer 4 advances the lone Wizard feeder to row 10 (74)', r.b1a === 74, `got ${r.b1a}`);
ck('B1b. Artificer 5 → row 11 (90)', r.b1b === 90, `got ${r.b1b}`);
ck('B1c. per-grant designations split 2 arcane / 1 psionic (26 / 25)', r.b1c[0] === 26 && r.b1c[1] === 25, `got ${JSON.stringify(r.b1c)}`);
ck('B2a. Arcane Trickster 9: row 14 (154), CL 14', r.b2a[0] === 154 && r.b2a[1] === 14, `got ${JSON.stringify(r.b2a)}`);
ck('B2b. Arcane Trickster 10: Consummate adds the 7th advance (178), CL = char level 19', r.b2b[0] === 178 && r.b2b[1] === 19, `got ${JSON.stringify(r.b2b)}`);
ck('B2c. Psychic Trickster 10: 195, ML 19', r.b2c[0] === 195 && r.b2c[1] === 19, `got ${JSON.stringify(r.b2c)}`);
ck('B3. Soulstalker 9→10 on the printed schedule: 147 → 170', r.b3[0] === 147 && r.b3[1] === 170, `got ${JSON.stringify(r.b3)}`);
ck('B4. Guildmember Fort at 9/10 = +3/+3, both variants (the 11-25 master)', r.b4.every(x => x === 3), `got ${JSON.stringify(r.b4)}`);
ck('CTRL. Theurge 130/147, CL/ML 16 — unchanged', r.ctrlThg[0] === 130 && r.ctrlThg[1] === 147 && r.ctrlThg[2] === 16 && r.ctrlThg[3] === 16, `got ${JSON.stringify(r.ctrlThg)}`);
ck('CTRL. Elocater row 15 (195) — unchanged', r.ctrlElo === 195, `got ${r.ctrlElo}`);
ck('QB1. the level field refuses 21/0/blank/fractions, accepts 20', Array.isArray(r.qb1) && r.qb1[0] === false && r.qb1[1] === false && r.qb1[2] === false && r.qb1[3] === true && r.qb1[4] === false, r.qb1 === null ? 'helper absent' : JSON.stringify(r.qb1));

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
