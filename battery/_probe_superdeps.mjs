// _probe_superdeps.mjs — §326: THE DEPENDENCY ENGINE (Astra's PDI-1-5 under
// Adam's 11a-c; her specified battery: the Supernatural Mutation fixture at
// MS 9 with a 70 MP grant, the 16-case orphan table, the ordered-pair sweep,
// the Mindlink investment control, the five choosers, and the 141-row
// disposition census — HH "Complimentary Super-Powers", hh 20308-20314).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dir = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(process.env.CG_FILE || resolve(__dir, '../index.html'), 'utf8');
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(8837, '127.0.0.1', r));

const results = [];
const mark = (id, pass, note = '') => { results.push({ id, pass }); console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${id}${note ? ' — ' + note : ''}`); };

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e).slice(0, 200)));
await page.evaluateOnNewDocument(() => { window.print = () => {}; });
await page.goto('http://127.0.0.1:8837/', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('typeof qdBespokeBuild === "function" && typeof buySuperPower === "function"', { timeout: 60000 });

const t = async (id, fn, timeout) => { try { const r = await page.evaluate(fn); mark(id, r === true || (r && r.pass === true), (r && r.note) || (r === true ? '' : JSON.stringify(r).slice(0, 380))); } catch (e) { mark(id, false, String(e).slice(0, 380)); } };

await page.evaluate(() => {
  window.__choices = [];
  window.openChoiceModal = (title, opts, cb) => {
    if (__choices.length && opts && opts.length) { const w = __choices.shift(); return cb(w === null ? null : (opts.find(o => o.includes(w)) || opts[0])); }
    cb(opts && opts.length ? opts[0] : null);
  };
  window.__confirms = [];
  window.confirmModal = async () => (__confirms.length ? __confirms.shift() : true);
  window.confirm = () => (__confirms.length ? __confirms.shift() : true);
  window.__qb = (steps, name) => {
    const r = qdBespokeBuild({ steps, sixLevels: { arcane: 0, divine: 0, heroic: 3, mutation: 9, psionic: 0, tech: 5 }, presetName: 'Custom', race: 'Human', hybrid: null, name, occupation: '' });
    if (!r.ok) throw new Error('build failed: ' + r.reason);
    return r.char;
  };
  // her fixture: Supernatural Mutation, MS 9, a 70 MP grant
  window.__mk = () => {
    const c = __qb([{ name: 'Fighter', levels: 2 }], 'SD');
    c.feats = (c.feats || []).concat([{ name: 'Supernatural Mutation' }]);
    c.superMutantTier = 'mega';
    c.mpGrants = [{ amount: 70, note: 'probe grant' }];
    c.powers = [];
    chars.length = 0; chars.push(c); curId = c.id; save();
    return c;
  };
  window.__supers = (c) => (c.powers || []).filter(p => p.pool === 'super');
  window.__buy = async (name, picks) => {
    const s = SPELLS_DB.find(x => x.name === name);
    if (!s) return 'nospell';
    if (picks) for (const p of picks) __choices.push(p);
    _pwBrowseList = [s];
    const c = chars.find(x => x.id === curId);
    const n0 = __supers(c).length;
    await buySuperPower(0);
    __choices.length = 0;
    return __supers(c).length > n0 ? 'ok' : 'refused';
  };
  window.__removeByName = async (name, paidOnly) => {
    const c = chars.find(x => x.id === curId);
    const i = c.powers.findIndex(p => p.name === name && p.pool === 'super' && (!paidOnly || !p.free));
    if (i < 0) return 'absent';
    await removePowerAt(i);
    return 'done';
  };
});

// ---- SD1: her 16-case orphan table — withdrawal reaches every depth ----
await t('SD1. PDI-1 (11a): removing the sole purchase withdraws its complimentary tree at EVERY depth — her 16 cases, zero survivors', async () => {
  const rows = ['Control Weather', 'Invisibility, Mass', 'Major Image', 'Mind Switch, True', 'Permanent Image', 'Persistent Image', 'Storm of Vengeance', 'Sunbeam', 'Sunburst', 'Time Stop', 'Tornado Blast', 'Veil', 'Waves of Exhaustion', 'Waves of Fatigue', 'Whirlwind', 'Wind Wall'];
  const bad = [];
  for (const name of rows) {
    const c = __mk();
    const r = await __buy(name);
    if (r !== 'ok') { bad.push(name + ':' + r); continue; }
    const granted = __supers(c).filter(p => p.free).length;
    await __removeByName(name, true);
    const left = __supers(c).map(p => p.name);
    if (left.length) bad.push(`${name} left [${left.join(',')}] (had ${granted} grants)`);
  }
  return bad.length === 0 || { bad: bad.slice(0, 6) };
});

// ---- SD2: the ordered-pair sweep — multi-source entitlement survives either withdrawal ----
await t('SD2. PDI-2: across every overlapping ordered pair, removing either root leaves exactly the survivor\'s own clean set', async () => {
  // clean sets per root
  const roots = SPELLS_DB.filter(s => /includes/i.test(s.mp_note || '')).map(s => s.name);
  const cleanSets = {};
  for (const r of roots) {
    const c = __mk();
    const ok = await __buy(r);
    cleanSets[r] = ok === 'ok' ? new Set(__supers(c).filter(p => p.free).map(p => p.name)) : null;
  }
  const pairs = [];
  for (const a of roots) for (const b of roots) {
    if (a >= b || !cleanSets[a] || !cleanSets[b]) continue;
    const inter = [...cleanSets[a]].filter(x => cleanSets[b].has(x));
    if (!inter.length) continue;
    if (cleanSets[a].has(b) || cleanSets[b].has(a)) continue;   // one grants the other — her exclusion
    pairs.push([a, b]);
  }
  let wrong = 0, missing = 0, extra = 0, ran = 0;
  const examples = [];
  for (const [a, b] of pairs) {
    for (const [first, second] of [[a, b], [b, a]]) {
      const c = __mk();
      if (await __buy(first) !== 'ok' || await __buy(second) !== 'ok') continue;
      const paidBoth = __supers(c).filter(p => !p.free).length === 2;
      await __removeByName(first, true);
      ran++;
      const remaining = new Set(__supers(c).map(p => p.name));
      const expected = new Set([second, ...cleanSets[second]]);
      const miss = [...expected].filter(x => !remaining.has(x));
      const ext = [...remaining].filter(x => !expected.has(x));
      if (!paidBoth || miss.length || ext.length) {
        wrong++; missing += miss.length; extra += ext.length;
        if (examples.length < 3) examples.push(`${first}→${second}: -[${miss.join(',')}] +[${ext.join(',')}]`);
      }
    }
  }
  console.log(`      (SD2 census: ${pairs.length} overlapping pairs · ${ran} ordered runs · wrong ${wrong} · missing ${missing} · extraneous ${extra})`);
  return (ran >= 20 && wrong === 0) || { ran, wrong, missing, extra, examples };
});

// ---- SD3: the Mindlink investment control (11b) ----
await t('SD3. 11b: a paid investment survives its twin grant; reallocation is deliberate, released once; multi-source grants survive either order', async () => {
  const out = {};
  // paid first, granted second — the payment stands
  let c = __mk();
  await __buy('Mindlink');
  const paidMp = __supers(c).find(p => p.name === 'Mindlink').mp;
  await __buy('Mind Switch, True');
  const mlRec = __supers(c).find(p => p.name === 'Mindlink');
  out.paidKept = mlRec && !mlRec.free && mlRec.mp === paidMp;
  await __removeByName('Mind Switch, True', true);
  const after = __supers(c).find(p => p.name === 'Mindlink');
  out.survivesParent = after && !after.free && after.mp === paidMp;      // her passing control, preserved
  // the reallocation: remove the PAID Mindlink while the grant source lives
  c = __mk();
  await __buy('Mindlink'); await __buy('Mind Switch, True');
  __choices.length = 0; __choices.push('Cancel');
  await __removeByName('Mindlink', true);
  const decl = __supers(c).find(p => p.name === 'Mindlink');
  out.declineIntact = decl && !decl.free && decl.mp === paidMp;          // decline leaves both payments
  __choices.length = 0; __choices.push('Surrender');
  const spentBefore = getMPState(c).totalSpent;
  await __removeByName('Mindlink', true);
  const realloc = __supers(c).find(p => p.name === 'Mindlink');
  out.reallocated = realloc && realloc.free === true && realloc.mp === 0
    && getMPState(c).totalSpent === spentBefore - paidMp;                // released exactly once
  // Anchored Navigation + Brain Spider → one Mindlink, two sources, either withdrawal survives
  for (const [first, second] of [['Anchored Navigation', 'Brain Spider'], ['Brain Spider', 'Anchored Navigation']]) {
    c = __mk();
    if (await __buy(first) !== 'ok' || await __buy(second) !== 'ok') return { note: 'pair refused: ' + first };
    const ml = __supers(c).find(p => p.name === 'Mindlink');
    if (!(ml && ml.free && (ml.srcs || []).length === 2)) return { twoSrcs: false, srcs: ml && ml.srcs };
    await __removeByName(first, true);
    const kept = __supers(c).find(p => p.name === 'Mindlink');
    if (!(kept && kept.free && (kept.srcs || []).includes(second) && !(kept.srcs || []).includes(first))) return { order: first, kept: kept && kept.srcs };
  }
  out.multiSource = true;
  return (out.paidKept && out.survivesParent && out.declineIntact && out.reallocated && out.multiSource) || out;
});

// ---- SD4: the five choosers (PDI-3) ----
await t('SD4. PDI-3: the required chooser presents both branches, follows the chosen branch\'s own grants, and cancels clean', async () => {
  const out = {};
  // Mislead → Major Image must reach Minor Image and Silent Image
  let c = __mk();
  await __buy('Mislead', ['Major Image']);
  const names = __supers(c).map(p => p.name);
  out.cascade = names.includes('Major Image') && names.includes('Silent Image')
    && !names.includes('Greater Invisibility');
  const rec = __supers(c).find(p => !p.free);
  out.recorded = rec && rec.choices && rec.choices['Mislead'] === 'Major Image';
  // the other branch
  c = __mk();
  await __buy('Mislead', ['Invisibility, Greater']);
  const n2 = __supers(c).map(p => p.name);
  out.branch2 = n2.includes('Invisibility, Greater') && !n2.includes('Major Image');
  // cancel at the chooser = a clean cancellation
  c = __mk();
  const spent0 = getMPState(c).totalSpent;
  await __buy('Teleport', [null]);
  out.cancelClean = __supers(c).length === 0 && getMPState(c).totalSpent === spent0;
  // the remaining three choosers prompt and grant their pick
  for (const [parent, pick] of [['Locate Creature', 'Scent of the Quarry'], ['Resurrection', 'Revivify'], ['True Resurrection', 'Raise Dead']]) {
    c = __mk();
    if (await __buy(parent, [pick]) !== 'ok') return { refused: parent };
    if (!__supers(c).some(p => p.name === pick && p.free)) return { parent, missing: pick, got: __supers(c).map(p => p.name) };
  }
  out.allFive = true;
  return (out.cascade && out.recorded && out.branch2 && out.cancelClean && out.allFive) || out;
});

// ---- SD5: the direct-removal guard (PDI-5, 11c) + restoration without a second charge ----
await t('SD5. PDI-5/11c: a sourced grant never removes directly — the GM restriction records, and withdrawing it restores free', async () => {
  const c = __mk();
  await __buy('Permanent Image');
  const out = {};
  out.granted = __supers(c).some(p => p.name === 'Minor Image' && p.free);
  __confirms.length = 0; __confirms.push(false);                         // decline the GM door — kept
  await __removeByName('Minor Image');
  out.kept = __supers(c).some(p => p.name === 'Minor Image');
  __confirms.length = 0; __confirms.push(true);                          // the exceptional GM restriction
  await __removeByName('Minor Image');
  out.restricted = !__supers(c).some(p => p.name === 'Minor Image')
    && (c.gmExceptions || []).some(x => x.type === 'power-restriction' && x.target === 'Minor Image' && !x.status)
    && __supers(c).some(p => p.name === 'Permanent Image');              // the package otherwise whole
  const spent = getMPState(c).totalSpent;
  const ri = (c.gmExceptions || []).findIndex(x => x.type === 'power-restriction' && x.target === 'Minor Image');
  __confirms.length = 0; __confirms.push(true);                          // withdraw the ruling in the register
  await clearGMException(ri);
  out.restored = __supers(c).some(p => p.name === 'Minor Image' && p.free)
    && getMPState(c).totalSpent === spent;                               // no second charge
  return (out.granted && out.kept && out.restricted && out.restored) || out;
});

// ---- SD6: the 141-row disposition census (PDI-4) ----
await t('SD6. PDI-4: the census — the eight reversed-alias parents now grant; five choosers prompt; the residue is a named editorial queue', async () => {
  const roots = SPELLS_DB.filter(s => /includes/i.test(s.mp_note || ''));
  let granted = 0, choosers = 0, refused = 0;
  const none = [];
  for (const s of roots) {
    const spec = superGrantSpec(s);
    if (spec.choices.length) { choosers++; continue; }
    if (spec.fixed.length) { granted++; continue; }
    none.push(s.name);
  }
  console.log(`      (SD6 census: ${roots.length} includes-rows · ${granted} grant · ${choosers} choosers · ${none.length} editorial: ${none.join(' | ')})`);
  const aliases = ['Restoration', 'Creation, Major', 'Creation, True', 'Affinity Field', 'Confusion', 'Geas/Quest', 'Globe of Invulnerability', 'Shades'];
  const aliasOk = aliases.every(n => { const s = SPELLS_DB.find(x => x.name === n); return s && superGrantSpec(s).fixed.length >= 1; });
  return (roots.length === 141 && choosers === 5 && aliasOk && granted >= 115 && none.length <= 21)
    || { total: roots.length, granted, choosers, aliasOk, none: none.length };
});

await browser.close();
server.close();
const passed = results.filter(r => r.pass).length;
console.log(`${passed}/${results.length} checks passed · ${consoleErrors.length} console errors`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'));
process.exit(passed === results.length && !consoleErrors.length ? 0 : 1);
