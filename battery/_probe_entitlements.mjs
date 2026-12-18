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

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
