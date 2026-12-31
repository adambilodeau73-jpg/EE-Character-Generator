// _probe_cci.mjs — §318: CREATURE–CHARACTER INTEROPERABILITY, first cut
// (Astra's CCI-1, Critical — the preserve-trap's FIFTH bite) + the B–D
// verification strays that ride the same CG ship (COM-13 fractional inputs,
// COM-14 the exported initiative total under Adam's DEX-check ruling).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8833, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8833/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof importCreatureSeed === "function"', { timeout: 60000 });

const t = async (id, fn) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 340))); } catch (e) { mark(id, false, String(e).slice(0, 340)); } };

await page.evaluate(() => {
  window.openChoiceModal = (title, opts, cb) => cb(opts && opts.length ? opts[0] : null);
  window.confirmModal = async () => true;
  window.confirm = () => true;
  window.__editSaveUnchanged = async () => { editCurrentChar(); await saveCharacter(); return chars.find(x => x.id === curId); };
  window.__qb = (steps, name) => {
    const r = qdBespokeBuild({ steps, sixLevels: { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    chars.length = 0; chars.push(r.char); curId = r.char.id; save();
    return r.char;
  };
  window.__seed = () => {
    chars.length = 0;
    importCreatureSeed({
      fam: 'Probe Ogre', label: 'Probe Ogre', type: 'Giant', size: 'Large',
      hit_dice: '4d8+8 (26 hp)', level_adjustment: '+2',
      attributes: 'Str 21, Dex 8, Con 15, Int 6, Wis 10, Cha 7',
      touch_full_ac_t_ac: '16 (full), +5 natural', t_ac_system_adj: '+25 HP',
      advancement: '5-8 HD',
    });
    const c = chars[chars.length - 1];
    curId = c.id; save();
    return c;
  };
});

// ================= CCI-1 — the snapshot survives, heals, and never goes stale =================
await t('CX1. CCI-1: an unchanged edit-save KEEPS the _monstrous snapshot — the record stays portable', async () => {
  const c0 = __seed();
  const hadSnap = !!c0._monstrous;
  const ecl0 = c0.totalLvl, race0 = c0.race;
  let c = c0;
  for (let i = 0; i < 2; i++) c = await __editSaveUnchanged();     // her bite: one pass stripped it
  const survives = !!c._monstrous && c._monstrous.raceName === race0 && c.race === race0;
  const stable = c.totalLvl === ecl0;
  return (hadSnap && survives && stable) || { hadSnap, survives, stable, race: c.race };
});

await t('CX2. CCI-1: a bitten record HEALS from uniquely matching definitions; lost evidence is NAMED, never repriced', async () => {
  const c = __seed();
  const race = c.race;
  // the bitten legacy record: snapshot gone, registry still live
  delete c._monstrous; save();
  const healed = monstrousHeal(c) === 'healed'
    && c._monstrous && c._monstrous.raceName === race
    && JSON.stringify(c._monstrous.raceDef) === JSON.stringify(RACES[race]);
  // evidence gone too: the export names the dependency and the record stands
  delete c._monstrous;
  const _saved = { r: RACES[race], s: monstrousStore.races[race] };
  delete RACES[race]; delete monstrousStore.races[race];
  const missing = monstrousHeal(c) === 'missing' && !c._monstrous;
  const lost = monstrousExportCheck([c]);
  const named = lost.length === 1 && lost[0] === c.name && c.race === race;   // preserved, not repriced
  RACES[race] = _saved.r; monstrousStore.races[race] = _saved.s;              // restore the registry
  const healsBack = monstrousHeal(c) === 'healed';
  return (healed && missing && named && healsBack) || { healed, missing, named, healsBack };
});

await t('CX3. CCI-1: a DELIBERATE race change drops the stale snapshot — base heroes carry none', async () => {
  const c = __seed();
  editCurrentChar();
  document.getElementById('c-race').value = 'Human';               // the GM re-races the hero
  await saveCharacter();
  const c2 = chars.find(x => x.id === curId);
  const dropped = c2.race === 'Human' && !c2._monstrous;           // no stale defs ride along
  const base = __qb([{ name: 'Fighter', levels: 3 }], 'CX3b');
  const c3 = await __editSaveUnchanged();
  const baseClean = !c3._monstrous && monstrousHeal(c3) === 'base';
  return (dropped && baseClean) || { dropped, baseClean, race: c2.race, snap: !!c2._monstrous };
});

// ================= COM-13 — the ORIGINAL number is validated =================
await t('CX4. COM-13: 1.9 is refused at all four adjustment doors — nothing floors into an amount nobody entered', () => {
  const c = __qb([{ name: 'Fighter', levels: 6 }], 'CX4');
  c.currentHP = 40; c.nlDmg = 10; save();
  const el = document.getElementById('tr-hp-adj');
  el.value = '1.9'; adjustHP('dmg');
  const dmgRefused = c.currentHP === 40;
  el.value = '1.9'; adjustHP('heal');
  const healRefused = c.currentHP === 40;
  el.value = '1.9'; adjustNL('dmg');
  const nlRefused = c.nlDmg === 10;
  el.value = '1.9'; adjustNL('heal');
  const nlHealRefused = c.nlDmg === 10;
  el.value = '2'; adjustHP('dmg');
  const legal = c.currentHP === 38;
  return (dmgRefused && healRefused && nlRefused && nlHealRefused && legal) || { dmgRefused, healRefused, nlRefused, nlHealRefused, legal };
});

// ================= COM-14 — the export carries the complete initiative check =================
await t('CX5. COM-14 (Adam\'s DEX-check ruling): the export stamps init.total — Improved Initiative rides, DEX alone does not win', () => {
  const a = __qb([{ name: 'Fighter', levels: 4 }], 'CX5a');
  a.attrs[1] = 14; a.feats = (a.feats || []).concat([{ name: 'Improved Initiative' }]);
  monstrousExportCheck([a]);
  const withFeat = a.initTotal === 6;                              // +2 DEX +4 feat
  const b = __qb([{ name: 'Fighter', levels: 4 }], 'CX5b');
  b.attrs[1] = 18;
  monstrousExportCheck([b]);
  const dexOnly = b.initTotal === 4;                               // her tie: DEX 14 + feat beats DEX 18
  const zero = (() => { const z = __qb([{ name: 'Fighter', levels: 1 }], 'CX5z'); z.attrs[1] = 10; monstrousExportCheck([z]); return z.initTotal === 0; })();   // an explicit 0 is a real value
  return (withFeat && dexOnly && zero) || { withFeat, dexOnly, zero, a: a.initTotal, b: b.initTotal };
});

// ================= CIP-9 — healing demands corroboration =================
await t('CX6. CIP-9: a same-name impostor definition contradicting the stored ECL never heals — the record stays unresolved', async () => {
  let c = __seed();
  c = await __editSaveUnchanged();                                   // the recompute stamps the stored ECL
  const race = c.race;
  const eclStamped = typeof c.ecl === 'number' && c.ecl === c.totalLvl + 2;   // RLM +2 in the fixture
  const trueDef = RACES[race];
  // the bitten record meets the IMPOSTOR (same name, RLM +1)
  delete c._monstrous; save();
  const impostor = JSON.parse(JSON.stringify(trueDef)); impostor.ecl = 1;
  RACES[race] = impostor; monstrousStore.races[race] = impostor;
  const refused = monstrousHeal(c) === 'missing' && !c._monstrous;   // her 7-into-5 is dead
  const named = monstrousExportCheck([c]).length === 1;              // and the export says so
  // the TRUE definition corroborates and heals
  RACES[race] = trueDef; monstrousStore.races[race] = trueDef;
  const healed = monstrousHeal(c) === 'healed' && c._monstrous && c._monstrous.raceDef.ecl === 2;
  return (eclStamped && refused && named && healed) || { eclStamped, refused, named, healed, ecl: c.ecl, tl: c.totalLvl };
});

// ================= CIP-12 — filenames keep the name's letters =================
await t('CX7. CIP-12: Zoë, Zo and 雪 export to distinct, non-empty filenames — the display names untouched', async () => {
  window.HTMLAnchorElement.prototype.click = function () { window.__dl = this.download; };
  const dl = (name) => {
    const c = __qb([{ name: 'Fighter', levels: 1 }], name);
    exportCurrentHero();
    return window.__dl;
  };
  const a = dl('Zoë'), b2 = dl('Zo'), c3 = dl('雪'), d = dl('CON');
  const distinct = new Set([a, b2, c3, d]).size === 4;
  const unicodeKept = a.includes('Zoë') && c3.includes('雪');        // her Zo.json collision and bare .json are dead
  const nonEmpty = [a, b2, c3, d].every(x => /.+_[a-zA-Z0-9]+\.json$/.test(x));
  const nameKept = chars.find(x => x.id === curId).name === 'CON';   // the display name itself never changes
  return (distinct && unicodeKept && nonEmpty && nameKept) || { a, b2, c3, d, distinct, unicodeKept, nonEmpty };
});

// ================= CIP-9b — the rejection's evidence survives the Sheet =================
await t('CX8. CIP-9b: Sheet, save, reload and re-export cannot let a rejected impostor validate itself — ECL holds until an explicit resolution', async () => {
  let c = __seed();
  c = await __editSaveUnchanged();                                   // stamps the stored ECL (6 = 4 + RLM 2)
  const race = c.race;
  const trueDef = RACES[race];
  const impostor = JSON.parse(JSON.stringify(trueDef)); impostor.ecl = 1;
  delete c._monstrous;
  RACES[race] = impostor; monstrousStore.races[race] = impostor;      // the damaged record meets the impostor
  const refused = monstrousHeal(c) === 'missing'
    && c._monstrousUnresolved && c._monstrousUnresolved.rlm === 2;    // the evidence persists
  // her laundering sequence: Sheet → save → reload → export, twice
  let held = true;
  for (let i = 0; i < 2; i++) {
    refreshEclXp(c); renderSheet();                                   // the recompute that used to adopt the +1
    c = await __editSaveUnchanged();
    const disk = JSON.parse(storeGet('dxd20v2_chars')).find(x => x.id === c.id);   // the reload view
    const lost = monstrousExportCheck([c]);
    if (c.ecl !== 6 || disk.ecl !== 6 || c._monstrous || lost.length !== 1) { held = false; break; }
  }
  // the explicit resolution: the corroborating definition arrives
  RACES[race] = trueDef; monstrousStore.races[race] = trueDef;
  const resolved = monstrousHeal(c) === 'healed' && !c._monstrousUnresolved && c._monstrous.raceDef.ecl === 2;
  refreshEclXp(c);
  const settled = c.ecl === 6;
  return (refused && held && resolved && settled) || { refused, held, resolved, settled, ecl: c.ecl };
});

await t('CX9. CIP-12b: namesakes with coinciding id tails still export to distinct files', () => {
  chars.length = 0;
  const mk = (id) => { const r = qdBespokeBuild({ steps: [{ name: 'Fighter', levels: 1 }], sixLevels: { arcane: 5, divine: 5, heroic: 3, mutation: 0, psionic: 5, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name: 'Twin', occupation: '' }); r.char.id = id; chars.push(r.char); return r.char; };
  const a = mk('aa-001234'), b2 = mk('bb-001234');                    // her Twin_1234 pair
  window.HTMLAnchorElement.prototype.click = function () { window.__dl = this.download; };
  curId = a.id; exportCurrentHero(); const fa = window.__dl;
  curId = b2.id; exportCurrentHero(); const fb = window.__dl;
  return (fa !== fb && fa.startsWith('Twin_') && fb.startsWith('Twin_')) || { fa, fb };
});

// ================= CIP-9c — the import captures evidence before the Sheet =================
await t('CX10. CIP-9c: Sheet-first after import cannot launder the impostor — evidence is captured at the import write', async () => {
  // forge the damaged traveling record in this profile, then evict it
  let c = __seed();
  c = await __editSaveUnchanged();
  const race = c.race;
  const trueDef = JSON.parse(JSON.stringify(RACES[race]));
  const record = JSON.parse(JSON.stringify(c));
  delete record._monstrous; delete record._monstrousUnresolved;      // the damaged legacy file
  record.id = 'traveler-9c';
  chars.length = 0; curId = null; save();
  // the receiving profile knows a same-name IMPOSTOR
  const impostor = JSON.parse(JSON.stringify(trueDef)); impostor.ecl = 1;
  RACES[race] = impostor; monstrousStore.races[race] = impostor;
  // her route 2: import → Sheet directly (no export in between)
  importRosterFile({ files: [new File([JSON.stringify([record])], 'r.json', { type: 'application/json' })], value: '' });
  await new Promise(r => setTimeout(r, 150));
  const c2 = chars.find(x => x.id === 'traveler-9c');
  const captured = c2 && c2._monstrousUnresolved && c2._monstrousUnresolved.rlm === 2 && !c2._monstrous;
  curId = c2.id; refreshEclXp(c2); renderSheet(); save();            // the laundering route
  const held = c2.ecl === 6
    && JSON.parse(storeGet('dxd20v2_chars')).find(x => x.id === 'traveler-9c').ecl === 6;
  const named = monstrousExportCheck([c2]).length === 1 && !c2._monstrous;   // no +1 embedded
  RACES[race] = trueDef; monstrousStore.races[race] = trueDef;       // recovery
  const resolved = monstrousHeal(c2) === 'healed' && c2._monstrous.raceDef.ecl === 2;
  return (captured && held && named && resolved) || { captured, held, named, resolved, ecl: c2 && c2.ecl };
});

// ================= PPP-1/2/3/4/7 — the import gates =================
await t('CX11. PPP-1: publications, armory files, sessions and MIXED rosters never become heroes — and nothing writes', async () => {
  chars.length = 0; curId = null; save();
  const n0 = () => chars.length;
  const imp = async (payload) => { importRosterFile({ files: [new File([JSON.stringify(payload)], 'x.json', { type: 'application/json' })], value: '' }); await new Promise(r => setTimeout(r, 120)); };
  const pub = { kind: 'demo-publication', name: 'Salt Meridian', edition: 1, classes: [{ name: 'Beacon Keeper', hit_die: 8 }], feats: [{ name: 'Salt Grip' }], gm: 'SECRET-TIDE' };
  await imp(pub);
  const pubNo = n0() === 0;                                        // her supplement-as-hero is dead
  await imp({ _kind: 'ee-homebrew-gear', name: 'Armory', id: 'a1', gear: [] });
  const armNo = n0() === 0;
  await imp({ id: 's-1', events: [], combat: [], seq: 0 });
  const sesNo = n0() === 0;
  const ada = { id: 'cg-ada', name: 'Ada', classes: [{ name: 'Fighter', level: 4 }], attrs: [14, 10, 10, 10, 10, 10], currentHP: 31, maxHP: 31 };
  await imp([ada, { _eeScenario: 1, id: 'sc1', name: 'Salt Coast', scales: {} }]);
  const mixNo = n0() === 0;                                        // the mixture rejects WHOLE
  await imp([ada]);
  const heroYes = n0() === 1 && chars[0].name === 'Ada';           // the genuine hero still enters
  return (pubNo && armNo && sesNo && mixNo && heroYes) || { pubNo, armNo, sesNo, mixNo, heroYes };
});

await t('CX12. PPP-2/3: the homebrew importer refuses characters, scenarios and future versions — and the prerequisite TRAVELS', async () => {
  homebrewFeats.length = 0; hbStoreSave();
  const imp = async (payload) => { hbImportFile({ files: [new File([JSON.stringify(payload)], 'x.json', { type: 'application/json' })], value: '' }); await new Promise(r => setTimeout(r, 120)); };
  await imp([{ id: 'cg-ada', name: 'Ada', classes: [{ name: 'Fighter', level: 4 }], attrs: [14, 10, 10, 10, 10, 10] }]);
  const noAda = !homebrewFeats.some(f => f.name === 'Ada');        // her Ada-the-feat is dead
  await imp({ _eeScenario: 1, name: 'Salt Coast', scales: {} });
  const noScene = !homebrewFeats.some(f => /Salt Coast/.test(f.name));
  await imp({ _eeHomebrew: 99, feats: [{ name: 'Future Feat', desc: 'x' }] });
  const noFuture = !homebrewFeats.some(f => /Future/.test(f.name));   // PPP-3: versions matter
  await imp({ _eeHomebrew: 1, feats: [{ name: 'Trial Step', desc: 'A salt-sure stride.', adj: [2, 0, 0, 0, 0, 0], pre: 'STR 18; Climb 8 ranks; Power Attack', free: false }] });
  const row = homebrewFeats.find(f => f.name === 'Trial Step');
  const preKept = row && row.pre === 'STR 18; Climb 8 ranks; Power Attack' && row.free === false;   // CA-4's dropped pre is dead
  return (noAda && noScene && noFuture && preKept) || { noAda, noScene, noFuture, preKept, n: homebrewFeats.length };
});

await t('CX13. PPP-4/7: magic never routes into armor; a refused write reverts and reports — the retry never doubles', async () => {
  homebrewGear.length = 0; hbgStoreSave();
  const imp = async (payload) => { hbgImport({ files: [new File([JSON.stringify(payload)], 'x.json', { type: 'application/json' })], value: '' }); await new Promise(r => setTimeout(r, 120)); };
  await imp({ _kind: 'ee-homebrew-gear', v: 1, gear: [{ name: 'Mist Charm', category: 'magic', ac: 2 }, { name: 'Brine Pike', category: 'weapon', dmg: '1d8' }] });
  const charmOut = !homebrewGear.some(g => g.name === 'Mist Charm') && !ARMOR_CATALOG.some(e => e.name === 'Mist Charm');   // her armor-charm is dead
  const pikeIn = homebrewGear.some(g => g.name === 'Brine Pike');
  // PPP-7: a refused write reverts the memory so the report is the truth
  homebrewGear.length = 0; hbgStoreSave();
  const _set = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { if (k === 'dxd20v2_homebrew_gear') throw new Error('quota'); return _set(k, v); };
  await imp({ _kind: 'ee-homebrew-gear', v: 1, gear: [{ name: 'Salt Blade', category: 'weapon', dmg: '1d6' }] });
  localStorage.setItem = _set;
  const reverted = homebrewGear.length === 0;                      // nothing retained in memory either
  await imp({ _kind: 'ee-homebrew-gear', v: 1, gear: [{ name: 'Salt Blade', category: 'weapon', dmg: '1d6' }] });
  const once = homebrewGear.filter(g => g.name === 'Salt Blade').length === 1;   // the retry lands exactly one
  return (charmOut && pikeIn && reverted && once) || { charmOut, pikeIn, reverted, once };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
