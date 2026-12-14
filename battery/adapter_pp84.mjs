// adapter_pp84.mjs — PILOT #2 ADAPTER (charter 2026-12-13 §6): executes Astra's sealed
// PP84.json fixtures against the CG and records the three-way matrix
// (fixture derivation | house oracle | observed application). Results go to a separate
// copy keyed by id; the sealed file is never written. Dispositions stay null for Adam.
//
// Class mapping (recorded per fixture where used):
//   psychicWarrior -> Warmind (E&E's holder of the War list, basic class)
//   cerebremancer  -> Psychic Theurge (E&E's alias, prestige)
// House-oracle legs derive from the HH extraction dumps (never from CG data), per the
// standing oracle doctrine; where the oracle has no clean leg, it reports null + note.
import { readFileSync, writeFileSync } from 'node:fs';
import { openCG, bookLines, parseClassTables } from './_oracle_lib.mjs';

const FIXTURE_FILE = process.argv[2] || 'C:/Users/adam_/Downloads/PP84.json';
// §292 regression doctrine: the pilot record (2026-12-14, baseline 7a5962e)
// is sealed — post-adjudication re-runs write to OUT below (overridable via
// PP84_OUT) so the 84 fixtures double as a free regression battery.
const OUT = process.env.PP84_OUT || 'C:/Users/adam_/OneDrive/Desktop/E&E/PP84_regression_latest.json';

const fx = JSON.parse(readFileSync(FIXTURE_FILE, 'utf8'));
const F = fx.fixtures;

// ---------- house oracle (book-extraction side) ----------
const HH = parseClassTables('hh');
const L = bookLines('hh');
const ceil = Math.ceil, floor = Math.floor;
const mod = s => floor((s - 10) / 2);
const CLASS_MAP = { psion: 'Psion', wilder: 'Wilder', psychicWarrior: 'Warmind', wizard: 'Wizard', cleric: 'Cleric', cerebremancer: 'Psychic Theurge' };
const KEYSTAT = { psion: 'INT', wilder: 'CHA', psychicWarrior: 'WIS', wizard: 'INT', cleric: 'WIS' };

function hhBasePP(fixClass, lvl) {
  const t = HH[CLASS_MAP[fixClass]];
  if (!t || !t.pp) return null;
  const v = t.pp[lvl - 1];
  return Number.isFinite(v) ? v : 0;
}
function hhBonus(score, lvl) { return ceil(Math.max(0, mod(score)) * lvl / 2); } // HH p.393 footnote: rounded UP

// printed PP from the HH extraction: the spell-name heading line, then the nearest
// "Power Points:" line below it (column interleave tolerated via a window scan).
function hhPrintedPP(name) {
  // the ENTRY heading, not a stray mention: require a "Level:" line in the same
  // window (short names like Light/Heal collide with table rows otherwise)
  const candidates = [];
  for (let i = 0; i < L.length; i++) {
    if (L[i].text.trim() !== name) continue;
    let pp = null, hasLevel = false;
    for (let j = i + 1; j < Math.min(L.length, i + 16); j++) {
      const m = L[j].text.match(/Power Points?:\s*(.+?)\s*$/);
      if (m && !pp) pp = { raw: m[1], page: L[j].page };
      if (/^Level:\s/.test(L[j].text)) hasLevel = true;
    }
    if (pp) candidates.push({ pp, hasLevel });
  }
  const best = candidates.find(c => c.hasLevel) || null;
  return best ? best.pp : null;
}
const PP_LADDER = [1, 1, 3, 5, 7, 9, 11, 13, 15, 17]; // index = power level (HH p.404 by-level formula)

function oracleFor(f) {
  const a = f.inputs.action, b = f.inputs.build, notes = [];
  const scores = b?.scores || {};
  const get = k => scores[k] ?? 10;
  const op = a.op;
  try {
    if (op === 'read_base') {
      const [cls, lvl] = Object.entries(b.classes)[0];
      const v = hhBasePP(cls, lvl);
      if (v == null) return { values: null, notes: ['no HH table parsed for ' + cls] };
      return { values: { base_pp: v }, notes: [`HH ${CLASS_MAP[cls]} table row ${lvl}`] };
    }
    if (op === 'read_bonus') {
      const [cls, lvl] = Object.entries(b.classes)[0];
      const key = KEYSTAT[cls];
      return { values: { bonus_pp: hhBonus(get(key), lvl) }, notes: [`HH p.393 footnote: ceil(mod×level/2) — E&E rounds UP where the SRD rounds down`] };
    }
    if (op === 'read_contributions') {
      const vals = {}; let sum = 0;
      for (const [cls, lvl] of Object.entries(b.classes)) {
        const v = (hhBasePP(cls, lvl) ?? 0) + hhBonus(get(KEYSTAT[cls]), lvl);
        vals[cls + '_pp'] = v; sum += v;
      }
      vals.combined_pp = sum;
      return { values: vals, notes: ['per-class HH table + ceil-bonus at class level; pooling semantics are HH p.53 (adjudication reference)'] };
    }
    if (op === 'advance') {
      const adv = b.classes.cerebremancer || 0;
      const charLevel = Object.values(b.classes).reduce((s, v) => s + v, 0);
      if ('psion_ml' in (f.derived_expectation?.values || {})) {
        // house advancer law (v8.31.0 / engine): the advancer boosts the pool's BEST
        // basic feeder automatically — no player designation exists in E&E.
        const pl = b.classes.psion || 0, wl = b.classes.wilder || 0;
        const best = wl >= pl ? 'wilder' : 'psion';
        const vals = { psion_ml: pl + (best === 'psion' ? adv : 0), wilder_ml: wl + (best === 'wilder' ? adv : 0) };
        return { values: vals, notes: ['house law: auto-best feeder (highest CL contribution) — the SRD\'s "must decide" has no E&E designation knob; the fixture\'s target selection is inapplicable'] };
      }
      const feeder = a.target;
      const fLvl = b.classes[feeder] || 0;
      const effRows = Math.min(20, fLvl + adv);
      const base = hhBasePP(feeder, effRows);
      // Perfected Technique (Theurge 10, GMG p.186): CL floors at character level;
      // PP stays at the advanced-rows table.
      const ml = adv >= 10 ? Math.max(charLevel, effRows) : effRows;
      const vals = { ml, base_pp: base, bonus_pp: hhBonus(get(KEYSTAT[feeder]), effRows) };
      return { values: vals, notes: adv >= 10
        ? ['house law: Perfected Technique floors CL at character level (' + charLevel + '); PP from the ' + effRows + '-row advancement']
        : ['Psychic Theurge advancement: feeder+advancer levels, HH table at the sum'] };
    }
    if (op === 'lookup_cost') {
      const p = hhPrintedPP(a.record.name);
      if (!p) return { values: null, notes: ['HH extraction: no clean Power Points line found (column interleave)'] };
      const n = parseInt(p.raw, 10);
      const clean = Number.isFinite(n) && String(n) === p.raw.trim();
      return { values: clean ? { printed_pp: n } : null,
               notes: [`HH print (p.${p.page}): "Power Points: ${p.raw}"` + (clean ? '' : ' — non-numeric override; semantic compare at adjudication')] };
    }
    if (op === 'spend' || op === 'augment') {
      // house law: per-manifestation ceiling = manifester level (the E&E per-casting cap)
      notes.push('house cap law: total PP per manifestation ≤ manifester level; pooling semantics HH p.53 (adjudication reference)');
      return { values: null, notes };
    }
    if (op === 'max_increments') {
      const p = hhPrintedPP(a.record.name);
      const base = p && Number.isFinite(parseInt(p.raw, 10)) ? parseInt(p.raw, 10) : PP_LADDER[a.record.list_level];
      // single-class build: ML = class level; cap = ML
      const [cls, lvl] = Object.entries(b.classes)[0];
      const cap = lvl;
      const usable = Math.min(a.budget_pp, cap);
      // step: parsed app-side; oracle uses step=1 unless the print says otherwise — noted
      return { values: null, notes: [`oracle arithmetic deferred to adjudication (augment step parsing is app-side); base=${base}, cap=ML ${cap}, budget=${a.budget_pp}`] };
    }
    return { values: null, notes: ['no oracle leg for op ' + op] };
  } catch (e) {
    return { values: null, notes: ['oracle error: ' + String(e).slice(0, 120)] };
  }
}

// ---------- application leg ----------
const { browser, page, errors } = await openCG();

// in-page helpers
await page.evaluate(() => {
  const TIERS = [['hero', typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES : {}], ['ordinary', typeof ORDINARY_CLASSES !== 'undefined' ? ORDINARY_CLASSES : {}], ['basic', BASIC_CLASSES], ['advanced', ADVANCED_CLASSES], ['prestige', PRESTIGE_CLASSES]];
  window.__tierOf = (name) => { for (const [t, tab] of TIERS) if (tab[name]) return t; return null; };
  window.__mkChar = (classesMap, scores) => {
    const MAP = { psion: 'Psion', wilder: 'Wilder', psychicWarrior: 'Warmind', wizard: 'Wizard', cleric: 'Cleric', cerebremancer: 'Psychic Theurge' };
    const classes = [];
    for (const [k, lvl] of Object.entries(classesMap || {})) {
      const name = MAP[k]; const tier = __tierOf(name);
      classes.push({ tier, name, level: lvl, first: classes.length === 0 });
    }
    const s = scores || {};
    return __oracleChar({ attrs: [10, 10, 10, s.INT ?? 10, s.WIS ?? 10, s.CHA ?? 10], classes });
  };
  window.__spellByName = (n) => SPELLS_DB.find(r => r.name === n) || null;
});

async function appFor(f) {
  return page.evaluate((fixture) => {
    const notes = [];
    const a = fixture.inputs.action, b = fixture.inputs.build;
    const op = a.op;
    const out = { values: null, extras: {}, notes };
    const MAPNOTE = { psychicWarrior: 'mapped psychicWarrior→Warmind (E&E War-list holder)', cerebremancer: 'mapped cerebremancer→Psychic Theurge (E&E alias)' };
    for (const k of Object.keys(b?.classes || {})) if (MAPNOTE[k]) notes.push(MAPNOTE[k]);
    try {
      const ch = b ? __mkChar(b.classes, b.scores) : null;
      const cs = ch ? computeCasterStats(ch) : null;
      const psi = cs ? cs.psionic : null;
      if (op === 'read_base') { out.values = { base_pp: psi.ppBase }; out.extras = { ppBonus: psi.ppBonus, ppMax: psi.ppMax, cl: psi.cl }; return out; }
      if (op === 'read_bonus') { out.values = { bonus_pp: psi.ppBonus }; out.extras = { ppBase: psi.ppBase, cl: psi.cl }; return out; }
      if (op === 'read_contributions') {
        const vals = {}; const RMAP = { Psion: 'psion', Wilder: 'wilder', Warmind: 'psychicWarrior', Wizard: 'wizard', Cleric: 'cleric', 'Psychic Theurge': 'cerebremancer' };
        let sum = 0;
        for (const ctr of (psi.contributors || [])) {
          const key = RMAP[ctr.class] || ctr.class;
          const v = (ctr.classPP || 0) + (ctr.classBonusPP || 0);
          vals[key + '_pp'] = (vals[key + '_pp'] || 0) + v; sum += v;
        }
        vals.combined_pp = sum;
        out.values = vals;
        out.extras = { pool_structure: 'single psionic pool, per-class ledgers', pool_cl: psi.cl, pool_max: psi.ppMax };
        return out;
      }
      if (op === 'advance') {
        const want = fixture.derived_expectation?.values || {};
        if ('psion_ml' in want || 'wilder_ml' in want) {
          const per = {};
          for (const ctr of (psi.contributors || [])) {
            const k = { Psion: 'psion_ml', Wilder: 'wilder_ml' }[ctr.class];
            if (k) per[k] = (per[k] || 0) + ((ctr.level ?? 0) + (ctr._advancedBy || 0));
          }
          out.values = per;
          const advCtr = (psi.contributors || []).find(c => c._isAdvancer);
          out.extras = { pool_cl: psi.cl, auto_fed: advCtr ? advCtr._advancesFeeder : null,
            contributors: (psi.contributors || []).map(c => ({ class: c.class, level: c.level, advancedBy: c._advancedBy || 0, adv: !!c._isAdvancer })) };
          notes.push('E&E has no advancer designation: the engine auto-feeds the pool\'s best basic contributor (observed: ' + (advCtr ? advCtr._advancesFeeder : '?') + '); the fixture\'s target parameter cannot be honored');
          return out;
        }
        out.values = { ml: psi.cl, base_pp: psi.ppBase, bonus_pp: psi.ppBonus };
        out.extras = { contributors: (psi.contributors || []).map(c => ({ class: c.class, level: c.level, adv: !!c._isAdvancer })) };
        return out;
      }
      if (op === 'lookup_cost') {
        const sp = __spellByName(a.record.name);
        if (!sp) { notes.push('spell not found: ' + a.record.name); return out; }
        const cost = powerCastCost(sp, a.record.list_level);
        out.values = { printed_pp: cost };
        out.extras = { db_power_points: sp.power_points, mode: a.mode || null };
        if (String(parseInt(sp.power_points, 10)) !== String(sp.power_points).trim())
          notes.push('DB field non-numeric ("' + sp.power_points + '") — app uses the by-level formula; static-source dependence: app cost derives from the same catalog ancestry as the export');
        else notes.push('static-source dependence: app cost reads the printed DB field (same ancestry as the export)');
        return out;
      }
      if (op === 'spend' || op === 'augment') {
        const sp = __spellByName(a.record.name);
        if (!sp) { notes.push('spell not found'); return out; }
        const cap = psi.cl;
        const pool = getPoolPPState(ch, 'psionic');
        const funds = (a.remaining_pp != null) ? a.remaining_pp : pool.current;
        if (a.remaining_pp != null) notes.push('remaining_pp override honored: funds = ' + a.remaining_pp + ' (fixture-depleted reserve)');
        const total = a.total_pp;
        const legal = total <= cap && total <= funds;
        out.values = { legal };
        out.extras = { cap_EPL: cap, pool_current: pool.current, pool_max: pool.max, funds_used: funds, total_requested: total };
        if (op === 'spend') {
          const beforeLedger = JSON.parse(JSON.stringify(ch.ppCurrent || {}));
          if (legal) {
            spendPoolPP(ch, 'psionic', total);
            const after = ch.ppCurrent?.psionic || {};
            const paid = {};
            for (const [k, v] of Object.entries(after)) {
              const b0 = (beforeLedger.psionic || {})[k];
              if (b0 !== v) paid[k] = (b0 ?? '(full)') + '→' + v;
            }
            out.extras.ledger_payment = paid;
            notes.push('E&E: ONE psionic pool with per-class ledgers; spend drains ledgers in contributor order regardless of source_class — the source_class concept has no separate-pool meaning here');
          }
          notes.push('app cap is the POOL manifester level (EPL ' + cap + '), not the source class\'s own level');
        }
        if (op === 'augment') {
          const aug = parseAugmentSpec(sp);
          out.extras.augment_step = aug ? aug.step : null;
          const base = powerCastCost(sp, a.record.list_level);
          out.extras.base_cost = base;
          if (aug && aug.step && a.increments != null) {
            const wellFormed = total === base + a.increments * aug.step;
            if (!wellFormed) notes.push('fixture total_pp ≠ base + increments×step as the app parses the augment (step ' + aug.step + ')');
          }
        }
        return out;
      }
      if (op === 'max_increments') {
        const sp = __spellByName(a.record.name);
        const aug = parseAugmentSpec(sp);
        const base = powerCastCost(sp, a.record.list_level);
        const cap = psi.cl;
        const usable = Math.min(a.budget_pp, cap);
        const step = aug?.step || 1;
        const inc = Math.max(0, Math.floor((usable - base) / step));
        out.values = { complete_increments: inc, minimum_pp_for_those_increments: base + inc * step };
        out.extras = { base_cost: base, step, cap_EPL: cap, budget: a.budget_pp };
        notes.push('app arithmetic: usable = min(budget, EPL cap); increments floor-divided by parsed step');
        return out;
      }
      if (op === 'ability_gate') {
        const key = Object.keys(b.classes)[0];
        const KEYATTR = { psion: 'INT', wilder: 'CHA', psychicWarrior: 'WIS' }[key] || 'INT';
        const score = (b.scores || {})[KEYATTR] ?? 10;
        const needs = 10 + a.record.list_level;
        const budget = getPowersBudget(ch);
        const bb = budget.psionic || Object.values(budget)[0] || {};
        out.values = { eligible: score >= needs };
        out.extras = { rule_check: `score ${score} vs 10+level ${needs}`, engine_maxPowerLvl: bb.maxPowerLvl ?? null };
        notes.push('PARTIAL OBSERVATION: the XPH-style key-score gate is computed from the rule; the engine\'s own eligibility surface is maxPowerLvl (recorded) — whether E&E enforces the score gate at manifest time is an adjudication question');
        return out;
      }
      if (op === 'read_daily_pp') {
        const poolName = Object.keys(b.classes)[0] === 'cleric' ? 'divine' : 'arcane';
        const p = cs[poolName];
        out.values = null;
        out.extras = { pool: poolName, ppBase: p.ppBase, ppBonus: p.ppBonus, ppMax: p.ppMax, cl: p.cl };
        notes.push('observation only (indeterminate fixture): E&E gives prepared casters true PP pools — recorded');
        return out;
      }
      if (op === 'read_united_pool') {
        const psiState = getPoolPPState(ch, 'psionic');
        const arcState = getPoolPPState(ch, 'arcane');
        out.values = null;
        out.extras = {
          psionic: { current: psiState.current, max: psiState.max, blended: psiState.blended || null, own: psiState.ownMax ?? null },
          arcane: { current: arcState.current, max: arcState.max, blended: arcState.blended || null, own: arcState.ownMax ?? null },
        };
        notes.push('observation only: Psychic Theurge united-pool display state recorded (Blended Technique semantics)');
        return out;
      }
      notes.push('unhandled op: ' + op);
      return out;
    } catch (e) {
      notes.push('app error: ' + String(e).slice(0, 200));
      return out;
    }
  }, f);
}

// ---------- matrix classification ----------
function classify(fixVals, oracleVals, appVals) {
  const has = v => v && typeof v === 'object' && Object.keys(v).length;
  if (!has(fixVals)) return 'OBSERVATION-ONLY';
  if (!has(appVals)) return 'APP-UNOBSERVED';
  const keys = Object.keys(fixVals);
  const eq = (x, y) => keys.every(k => x && y && x[k] === y[k]);
  const fa = eq(fixVals, appVals);
  if (!has(oracleVals)) return fa ? 'FIX=APP (oracle n/a)' : 'FIX≠APP (oracle n/a)';
  const fo = eq(fixVals, oracleVals);
  const oa = eq(oracleVals, appVals);
  if (fo && oa) return 'ALL-AGREE';
  if (fo && !oa) return 'FIX=ORACLE≠APP (probable implementation defect)';
  if (oa && !fo) return 'ORACLE=APP≠FIX (probable intentional divergence / derivation review)';
  if (fa && !fo) return 'FIX=APP≠ORACLE (probable oracle defect)';
  return 'THREE-WAY-DISAGREEMENT';
}

// ---------- run ----------
const results = [];
const tally = {};
for (const f of F) {
  const oracle = oracleFor(f);
  const app = await appFor(f);
  const cls = classify(f.derived_expectation?.values, oracle.values, app.values);
  tally[cls] = (tally[cls] || 0) + 1;
  results.push({
    id: f.id, category: f.category, title: f.title, basis: f.derived_expectation?.basis,
    fixture_expectation: f.derived_expectation?.values ?? null,
    house_oracle: oracle.values, oracle_notes: oracle.notes,
    observed_app: app.values, app_extras: app.extras, app_notes: app.notes,
    matrix: cls,
    adjudicated_expectation: null, outcome: null, notes: null,
  });
  console.log(`${f.id} [${f.category}] ${cls}`);
}
writeFileSync(OUT, JSON.stringify({
  pilot: 'Epics & Epochs / Pilot 2 — PP economy', executed: '2026-12-14',
  baseline: fx.baseline, fixture_sha256: 'd2c4a1782f2ac9c092f4edf0fcf435ce454db2d449196c2925e36c1ff34906f4',
  adapter: 'battery/adapter_pp84.mjs (Claude)', mapping: { psychicWarrior: 'Warmind', cerebremancer: 'Psychic Theurge' },
  tally, results,
}, null, 1));
console.log('\n== TALLY ==');
for (const [k, v] of Object.entries(tally)) console.log(`  ${String(v).padStart(3)}  ${k}`);
console.log(`\nwrote ${OUT}`);
console.log('console errors:', errors.length, errors.slice(0, 3));
await browser.close();
