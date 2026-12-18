// grant_audit.page.js — evaluated INSIDE the booted generator by battery.mjs (Suite 3).
// Grants every feat, talent, cybernetic and mutation, one at a time, to a fresh
// Fighter 4/Expert 2 and fingerprints every engine output (saves, AC, attacks for
// three loadouts, grapple, speeds, carry, DR, resistances, SR, hardness, MP, PP
// pools, skill totals, effective attributes, HP, maneuvers). Returns one row per
// entry: does its text CLAIM a number, and did ANY engine output move?
// A claim that moves nothing is the Rhad pattern: stored, never read.
const ATTR = { Str: 0, Dex: 1, Con: 2, Int: 3, Wis: 4, Cha: 5 };
const mkBase = () => {
  const r = qdBespokeBuild({ steps: [{ name: 'Fighter', levels: 4 }, { name: 'Expert', levels: 2 }], sixLevels: { arcane: 5, divine: 5, heroic: 5, mutation: 5, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name: 'Grant Audit', occupation: '' });
  const c = r.char; c.skills = {}; for (const s of SKILLS) c.skills[s.n] = 2;
  // §307: the fixture is a QUALIFIED owner — the entitlements engine now
  // sleeps a Hero-class talent whose class attribute floor (attrMin 13) or
  // named prerequisite fails, so a bare 10s fixture would read every Hero
  // talent as silent. The audit's question is "does a legitimate grant move
  // an engine output", so the fixture qualifies for everything: all six
  // attributes 18, and probe() grants the prereq chain where one is named.
  c.attrs = [18, 18, 18, 18, 18, 18];
  return c;
};
const LOADOUTS = [[{ id: 'ga-sw', catalogue: 'weapon', ref: 'Longsword', slot: 'main_hand', equipped: true, gadgets: [] }], [{ id: 'ga-bow', catalogue: 'weapon', ref: 'Longbow', slot: 'main_hand', equipped: true, gadgets: [] }], []];
const fp = (c) => {
  const o = {}, safe = (k, f) => { try { o[k] = f(); } catch (e) { o[k] = 'ERR ' + String(e).slice(0, 60); } };
  safe('sb', () => JSON.stringify(computeStatBlock(c)));
  safe('ac', () => JSON.stringify(computeACDisplay(c)));
  safe('gr', () => JSON.stringify(computeGrapple(c)));
  const keep = c.items;
  LOADOUTS.forEach((lo, i) => { c.items = lo; safe('wp' + i, () => JSON.stringify(computeEquippedWeaponSummaries(c).map(w => [w.attackBonus, w.damage, w.fullAttack, w.mods, w.riders, w.maneuvers]))); });
  c.items = keep;
  safe('sp', () => JSON.stringify(computeSpeeds(c)));
  safe('cc', () => JSON.stringify(computeCarryCapacity(c)));
  safe('dr', () => JSON.stringify(computeDR(c)));
  safe('rs', () => JSON.stringify(computeResistances(c)));
  safe('sr', () => JSON.stringify(computeSR(c)));
  safe('hi', () => JSON.stringify(computeHardnessIgnore(c)));
  safe('mp', () => JSON.stringify(getMPState(c).totalEarned));
  safe('pp', () => JSON.stringify(['arcane', 'divine', 'psionic'].map(k => (computeCasterStats(c)[k] || {}).ppMax)));
  safe('sk', () => SKILLS.map(s => quickSkillTotal(c, s.n, ({ STR: 0, DEX: 1, CON: 2, INT: 3, WIS: 4, CHA: 5 })[s.k] ?? 0)).join(','));
  // Skill-row lane: only entries filed under a REAL skill row count (a kit
  // keyed 'Repair (electrical)' reaches no row — that is the bug class, not
  // visibility). Conditional notes on real rows count; they show on the row.
  safe('skr', () => { const m = computeSkillMiscBonuses(c), rows = new Set(SKILLS.map(s => s.n)); return JSON.stringify(Object.keys(m).filter(k => rows.has(k)).sort().map(k => [k, m[k]])); });
  safe('skb', () => computeSkillPointBudget(c));
  safe('eff', () => JSON.stringify(effAttrs(c)));
  safe('hp', () => c.maxHP);
  safe('cs', () => SKILLS.filter(s => isClassSkill(s.n, c)).length);
  safe('mnv', () => JSON.stringify(computeManeuvers(c, {})));
  return o;
};
const claims = (t) => /[+−-]\s?\d+\b|\bdouble|\bimmun|\bbonus\b/i.test(t || '');
const f0 = fp(mkBase());
const moved = (c) => { const f1 = fp(c); return Object.keys(f0).some(k => f0[k] !== f1[k]); };
const rows = [];
// forceClaim: a grant that carries a chosen feat/skill IS a claim even when its
// text names no number (the Feat Implant that hid Rhad's Dodge said none).
// §307: `pre` runs on BOTH the baseline and the granted fixture — used to
// grant a talent's named prerequisite chain so the audited entry's OWN
// contribution is what moves (the engine now sleeps an unanchored talent,
// so a chained talent granted alone would read as silent; and the chain in
// the baseline keeps its contributions out of the delta).
const probe = (key, text, apply, forceClaim, structuredOnly, pre) => {
  const c = mkBase();
  let base = f0;
  if (pre) { const cb = mkBase(); pre(cb); base = fp(cb); pre(c); }
  apply(c);
  const f1 = fp(c);
  const visible = Object.keys(base).some(k => base[k] !== f1[k]);
  rows.push({ key, claim: !!forceClaim || (!structuredOnly && claims(text)), visible, d: (text || '').slice(0, 140) });
};
for (const ft of FEATS_DB) probe('feat:' + ft.n, ft.d, c => {
  const rec = { name: ft.n };
  if (ft.param) { const pk = ft.param.param_kind || ''; rec.param = /weapon/i.test(pk) ? 'Longsword' : /skill/i.test(pk) ? 'Hide' : (ft.param.classes || ft.param.options || [])[0]; }
  c.feats.push(rec);
});
const talentChainPre = (tl) => (c) => {
  c.talents = c.talents || [];
  const add = (nm, depth) => {
    if (depth > 4) return;
    const t = TALENTS_DB.find(x => x.n === nm); if (!t) return;
    for (const g of (t.prereqs || [])) {
      const o = g.find(x => x.type === 'talent');
      if (o && !c.talents.some(x => x.name === o.name)) { add(o.name, depth + 1); c.talents.push({ name: o.name }); }
    }
  };
  add(tl.n, 0);
};
for (const tl of TALENTS_DB) probe('talent:' + tl.n, tl.d, c => { c.talents = c.talents || []; c.talents.push({ name: tl.n, param: tl.takeable === 'multiple' ? 'Hide' : undefined }); if (typeof reconcileTalentHp === 'function') reconcileTalentHp(c); }, undefined, undefined, talentChainPre(tl));
for (const cy of CYBERNETICS_DB) probe('cyber:' + cy.n, cy.d, c => { c.cybernetics = [{ n: cy.n, param: cy.n === 'Feat Implant' ? 'Alertness' : (cy.n === 'Skill Implant' ? 'Hide' : undefined) }]; if (typeof syncCyberFeats === 'function') syncCyberFeats(c); }, ['Feat Implant', 'Skill Implant', 'Psi Implant'].includes(cy.n));
for (const m of MUTATIONS_DB) probe('mutation:' + m.name, (m.benefit || '') + ' ' + (m.drawback || ''), c => {
  c.mutations = [/\[Attribute\]/.test(m.name) ? { name: m.name, kind: 'attribute', attr: 'STR' } : { name: m.name }];
  if (/\[Attribute\] I\b|II|III|IV/.test(m.name)) c.mutations.unshift({ name: 'Extraordinary [Attribute]', kind: 'attribute', attr: 'STR' });
  if (typeof reconcileAttributeMutations === 'function') reconcileAttributeMutations(c);
  if (typeof syncCyberFeats === 'function') syncCyberFeats(c);   // v9.2.2: mutation-granted feats materialize here too
});
// Equipment (opened 2026-10-06): only STRUCTURED grants are claims (v9.1.0 data: effect.grants[]);
// the authored mechanics text carries table-side numbers (DCs, ranges) by design.
if (typeof EQUIPMENT_ITEMS !== 'undefined') for (const e of EQUIPMENT_ITEMS) probe('equipment:' + e.name, (e.effect && e.effect.text) || '', c => { c.items = (c.items || []).concat([{ id: 'ga-eq', catalogue: 'equipment', ref: e.name, equipped: true, gadgets: [], param: (e.effect && e.effect.param) ? e.effect.param.options[0] : undefined }]); }, !!(e.effect && ((e.effect.grants || []).some(g => g.v) || (e.effect.kind === 'bonus' && e.effect.amount))), true);
return rows;
