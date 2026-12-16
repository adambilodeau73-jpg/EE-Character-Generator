// §294 v9.23.0 THE SUNK INVESTMENT — targeted probe.
// The cross-class refund fix: skillsCC ledger, grandfather snapshot,
// status-at-purchase tracking, LIFO removal (Adam's rulings 2026-12-14/16).
import { openCG } from './_oracle_lib.mjs';

const { browser, page } = await openCG();
let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

const r = await page.evaluate(() => {
  const out = {};
  const SK = 'Concentration';

  // Scenario A — the player's exact case: Smart Hero with cross-class ranks,
  // then Psion. The old code refunded; the ledger must not.
  const a = __oracleChar({ classes: [{ name: 'Smart Hero', level: 3 }], attrs: [10, 10, 10, 15, 10, 10] });
  a.skills = { [SK]: 4 };
  out.aCrossBefore = !isClassSkill(SK, a);
  out.aSpent0 = skillPointsSpentOf(a);          // snapshots the ledger: 4 cc ranks
  a.classes.push({ name: 'Psion', level: 1 });
  out.aClassAfter = isClassSkill(SK, a);
  out.aSpent1 = skillPointsSpentOf(a);          // MUST still be 8 — no refund
  out.aPremium = JSON.stringify(crossClassPremiumOf(a));

  // Scenario B — purchases after the promotion price at the NEW status.
  _trackSkillEdit(a, SK, 4, 6); a.skills[SK] = 6;  // +2 ranks bought as a class skill
  out.bSpent = skillPointsSpentOf(a);           // 4×2 + 2×1 = 10
  out.bCC = (a.skillsCC || {})[SK];

  // Scenario C — LIFO removal: class-rate ranks refund first.
  _trackSkillEdit(a, SK, 6, 5); a.skills[SK] = 5;
  out.cSpent5 = skillPointsSpentOf(a);          // 4×2 + 1 = 9 (cc intact)
  out.cCC5 = (a.skillsCC || {})[SK];
  _trackSkillEdit(a, SK, 5, 3); a.skills[SK] = 3;
  out.cSpent3 = skillPointsSpentOf(a);          // cc clamps to 3 → 6
  out.cCC3 = (a.skillsCC || {})[SK];

  // Scenario D — the grandfather: a legacy multiclass save (no ledger) prices
  // at CURRENT status once — no retroactive penalty.
  const d = __oracleChar({ classes: [{ name: 'Smart Hero', level: 3 }, { name: 'Psion', level: 1 }], attrs: [10, 10, 10, 15, 10, 10] });
  d.skills = { [SK]: 4 };                       // class skill via Psion at snapshot
  out.dSpent = skillPointsSpentOf(d);           // 4 — grandfathered
  out.dCC = (d.skillsCC || {})[SK] || 0;
  return out;
});

ck('1. baseline: Concentration cross-class for the lone Smart Hero', r.aCrossBefore === true && r.aSpent0 === 8, `cross=${r.aCrossBefore}, spent=${r.aSpent0}`);
ck('2. THE FIX: adding Psion refunds nothing (spent stays 8)', r.aClassAfter === true && r.aSpent1 === 8, `class now=${r.aClassAfter}, spent=${r.aSpent1}`);
ck('3. premium itemizes the sunk surcharge', r.aPremium.includes('"prem":4') && r.aPremium.includes('×4'), r.aPremium);
ck('4. new ranks price at the new status (4cc×2 + 2×1 = 10)', r.bSpent === 10 && r.bCC === 4, `spent=${r.bSpent}, cc=${r.bCC}`);
ck('5. LIFO: first removal refunds the class-rate rank (spent 9, cc 4)', r.cSpent5 === 9 && r.cCC5 === 4, `spent=${r.cSpent5}, cc=${r.cCC5}`);
ck('6. LIFO: deeper removal clamps the cc bucket (spent 6, cc 3)', r.cSpent3 === 6 && r.cCC3 === 3, `spent=${r.cSpent3}, cc=${r.cCC3}`);
ck('7. grandfather: legacy multiclass save prices at current status (4, cc 0)', r.dSpent === 4 && r.dCC === 0, `spent=${r.dSpent}, cc=${r.dCC}`);

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
