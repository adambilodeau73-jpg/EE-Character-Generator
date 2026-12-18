// _probe_entitlements.mjs — §306: THE CHARACTER ENTITLEMENTS arc (Astra's
// CE-1–CE-9 study + supplement, 12-18; Adam's four gavels same day).
// Batch 1 = the two Criticals: CE-1 (Skill Focus's +3 was a dead letter —
// buildFeatBonuses never resolved param targets) and CE-2 (the cross-class
// purchase ledger evaporated on an unchanged edit-save). Failing-first
// against v9.30.2.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8825, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8825/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof saveCharacter === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 320))); } catch (e) { mark(id, false, String(e).slice(0, 320)); } };

await page.evaluate(() => {
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.confirmModal = async () => true;
  window.__qb = (steps, name) => {
    const r = qdBespokeBuild({ steps, sixLevels: { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r.char;
  };
  window.__editSaveUnchanged = async () => { editCurrentChar(); await saveCharacter(); return chars.find(x => x.id === curId); };
  window.SIX_ALL5 = () => ({ arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 });
});

// ================= CE-1 — Skill Focus grants its +3 =================
await t('CE1a. Skill Focus (Climb) lands as skill:Climb +3 — and a weapon parameter never becomes a skill grant', () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'CE1a');
  c.feats = c.feats || [];
  c.feats.push({ name: 'Skill Focus', param: 'Climb' });
  c.feats.push({ name: 'Weapon Focus', param: 'Longsword' });   // control: param of another role
  const fb = buildFeatBonuses(c);
  const rows = fb['skill:Climb'] || [];
  const granted = rows.some(r => r.value === 3 && /Skill Focus/.test(r.label));
  const once = rows.filter(r => /Skill Focus/.test(r.label)).length === 1;
  const noLiteral = !fb['param'];                               // the literal key never leaks
  const noWeaponLeak = !Object.keys(fb).some(k => k.startsWith('skill:') && (fb[k] || []).some(r => /Weapon Focus/.test(r.label)));
  return (granted && once && noLiteral && noWeaponLeak) || { granted, once, noLiteral, noWeaponLeak, keys: Object.keys(fb) };
});

await t('CE1b. two instances, two skills, +3 each exactly once — and the rendered Skills total carries it', () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }], 'CE1b');
  c.skills = { Climb: 2, Jump: 2 };
  const tot = (m, k) => (m[k] && m[k].total) || 0;
  const before = tot(computeSkillMiscBonuses(c), 'Climb');
  c.feats = (c.feats || []).concat([{ name: 'Skill Focus', param: 'Climb' }, { name: 'Skill Focus', param: 'Jump' }]);
  const misc = computeSkillMiscBonuses(c);
  const climb = tot(misc, 'Climb');
  const jump = tot(misc, 'Jump');
  const balance = tot(misc, 'Balance');
  return (climb === before + 3 && jump === before + 3 && balance === 0)
    || { before, climb, jump, balance };
});

// ================= CE-2 — the cross-class ledger survives the editor =================
await t('CE2. Fighter/Rogue with 2 cross-class Appraise ranks: three unchanged edit-saves keep the surcharge', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }, { name: 'Rogue', levels: 1 }], 'CE2');
  // the Fighter bought 2 Appraise ranks cross-class BEFORE Rogue made it a
  // class skill; 5 Climb ranks ride along (Astra's fixture)
  c.skills = Object.assign({}, c.skills, { Climb: 5, Appraise: 4 });
  c.skillsCC = { Appraise: 2 };
  save();
  const spent0 = (typeof skillPointsSpentOf === 'function') ? skillPointsSpentOf(chars.find(x => x.id === curId)) : null;
  let cc = null, spentN = null, c2 = null;
  for (let i = 0; i < 3; i++) c2 = await __editSaveUnchanged();
  cc = c2.skillsCC && c2.skillsCC.Appraise;
  spentN = (typeof skillPointsSpentOf === 'function') ? skillPointsSpentOf(c2) : null;
  const ranksKept = c2.skills && c2.skills.Appraise === 4 && c2.skills.Climb === 5;
  return (cc === 2 && ranksKept && spent0 === spentN)
    || { cc, ranksKept, spent0, spentN };
});

await t('CE2b. an EMPTY recorded ledger {} is a real record — it survives the editor without re-derivation', async () => {
  const c = __qb([{ name: 'Fighter', levels: 1 }, { name: 'Rogue', levels: 1 }], 'CE2b');
  c.skills = Object.assign({}, c.skills, { Appraise: 3 });   // class skill via Rogue NOW
  c.skillsCC = {};                                            // recorded: nothing was ever cross-class
  save();
  const c2 = await __editSaveUnchanged();
  const stillEmpty = c2.skillsCC && Object.keys(c2.skillsCC).length === 0;
  return stillEmpty === true || { skillsCC: c2.skillsCC };
});

// ================= PD-6 + CE-7 — the rank gates (Adam's R5) =================
await t('PD6a. typed over-cap ranks refuse at Save — the Marketeer door closes at the source', async () => {
  const c = __qb([{ name: 'Rogue', levels: 1 }], 'PD6a');
  c.attrs[3] = 14; save();
  renderSkills();
  const set = (name, v) => { const el = document.getElementById('skr-' + name.replace(/[^a-z0-9]/gi, '_')); if (!el) throw new Error('no input: ' + name); el.value = String(v); };
  // Astra's exact fixture: 6 in each (caps are 5/5/5 class, 2 cross)
  set('Bluff', 6); set('Diplomacy', 6); set('Gather Information', 6); set('Survival', 6);   // Survival = cross-class for a Rogue (cap 2)
  saveSkills();
  const refused = (c.skills['Bluff'] || 0) !== 6 && (c.skills['Survival'] || 0) !== 6;
  // legal allocation saves normally
  renderSkills();
  set('Bluff', 4); set('Diplomacy', 4); set('Gather Information', 4); set('Survival', 2);
  saveSkills();
  const legal = c.skills['Bluff'] === 4 && c.skills['Survival'] === 2;
  return (refused && legal) || { refused, legal, bluff: c.skills['Bluff'], sv: c.skills['Survival'] };
});

await t('PD6b. class entry counts LEGAL ranks only — over-cap stored values cannot qualify Marketeer', () => {
  const classes = [{ name: 'Rogue', tier: 'basic', level: 1 }];
  // an irregular record claims 6 ranks at level 1 (cap 5): entry must refuse
  const bad = checkClassPrereqsFromArray('Marketeer', classes,
    { 'Bluff': 6, 'Diplomacy': 6, 'Gather Information': 6, 'Knowledge (Business)': 6 }, [], SIX_ALL5());
  const refused = bad.met === false && bad.missing.length > 0;
  // the legitimate road: Rogue 2 (cap 6) with honest sixes qualifies on skills
  const ok = checkClassPrereqsFromArray('Marketeer', [{ name: 'Rogue', tier: 'basic', level: 2 }],
    { 'Bluff': 6, 'Diplomacy': 6, 'Gather Information': 6, 'Knowledge (Business)': 6 }, [], SIX_ALL5());
  const skillRowsMet = (ok.report || []).filter(g => g.options && g.options.some(o => /ranks/.test(o.desc))).every(g => g.met);
  return (refused && skillRowsMet) || { refused, skillRowsMet, missing: bad.missing.slice(0, 4) };
});

await t('PD6c. aggregate SP overspend hard-refuses even when every row is under its cap', async () => {
  const c = __qb([{ name: 'Rogue', levels: 1 }], 'PD6c');
  save();
  const budget = computeSkillPointBudget(c);
  renderSkills();
  // fill class skills at the per-row cap (5) until the total clearly exceeds the budget
  const names = ['Bluff', 'Diplomacy', 'Gather Information', 'Hide', 'Move Silently', 'Listen', 'Search', 'Spot', 'Climb', 'Balance', 'Escape Artist', 'Tumble', 'Open Lock', 'Disable Device', 'Sleight of Hand', 'Appraise'];
  let planned = 0;
  for (const n of names) {
    const el = document.getElementById('skr-' + n.replace(/[^a-z0-9]/gi, '_'));
    if (el) { el.value = '5'; planned += 5; }
  }
  if (planned <= budget) return { note: 'fixture too small', planned, budget };
  const before = skillPointsSpentOf(c);
  saveSkills();
  const after = skillPointsSpentOf(c);
  return (after === before) || { before, after, budget, planned };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
