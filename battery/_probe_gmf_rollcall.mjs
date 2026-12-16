// _probe_gmf_rollcall.mjs â€” GMF v0.9.9: the Roll Call session-history model.
// v0.9.8 checks (the lazy snapshot, legacy adoption, full-name identity) +
// Astra's RC1/RC2 regression table (her third letter; Adam approved the
// repair spec 2026-12-16; initiative-rail removal = combat housekeeping).
import puppeteer from 'puppeteer';
import { existsSync } from 'node:fs';
const GMF_URL = 'file:///' + (process.env.GMF_FILE || ['C:/Users/adam_/repos/EE-GM-Familiar/gmf.html', 'C:/Users/adam_/EE/EE-GM-Familiar/gmf.html'].find(p => existsSync(p)));

const browser = await puppeteer.launch({ headless: 'new' });
const page = await browser.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.goto(GMF_URL, { waitUntil: 'load', timeout: 60000 });

let pass = 0, fail = 0;
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' â€” ' + detail : ''}`); ok ? pass++ : fail++; };

// Shared in-page helpers, injected per evaluate as an IIFE (const inside a
// direct eval never escapes â€” destructure the returned object instead).
const HELPERS = `(() => ({
  mkFile:(payload)=>({files:[new File([JSON.stringify(payload)],'p.json',{type:'application/json'})],value:''}),
  tick:()=>new Promise(res=>setTimeout(res,120)),
  evs:(k)=>OPS.events.filter(e=>e.kind===k),
  replay:()=>{const set=(OPS.rosterSnapshot||[]).map(s=>({pid:s.pid,name:s.name}));
    for(const e of OPS.events){if(e.kind==='join')set.push({pid:e.pid,name:e.who});
      else if(e.kind==='depart'){const i=set.findIndex(x=>e.pid?x.pid===e.pid:x.name===e.who);if(i>=0)set.splice(i,1);}}
    return set.map(x=>x.name).sort().join(',');},
  party:(ns)=>ns.map(n=>({id:'cg-'+n,name:n,classes:[{name:'Fighter',level:5}]})),
}))()`;

// ---- Block 1: v0.9.8 basics + RC1a + RC1c + RC3 + RC4 ----
const r1 = await page.evaluate(async (H) => {
  const {mkFile,tick,evs,replay,party}=eval(H); const out = {};
  localStorage.clear(); ROSTER = []; TRAY = []; OPS = opsBlank();
  show('forge');
  document.getElementById('f-attrgen').checked = false; document.getElementById('f-tune').value = '0'; pmodsSave();
  forgeImport(mkFile(party(['Amber', 'Blue', 'Coral', 'Dawn']))); await tick();
  show('ops'); opsParty(); opsParty();                       // RC1a: Add Party twice
  out.oneParty = evs('party').length === 1 && evs('join').length === 0;
  out.stamped = (OPS.rosterSnapshot || []).length === 4;
  // RC1a: Extra joins, then Amber (opening) and Extra (late) both depart.
  show('forge');
  forgeImport(mkFile(party(['Extra']))); await tick();
  show('ops'); opsParty();
  out.joinExtra = evs('join').length === 1 && evs('join')[0].who === 'Extra' && !!evs('join')[0].pid;
  show('forge');
  forgeDropPC(ROSTER.findIndex(p => p.name === 'Amber'));
  forgeDropPC(ROSTER.findIndex(p => p.name === 'Extra'));   // the late joiner CAN leave now
  out.departs = evs('depart').map(e => e.who).sort().join(',');
  out.snapshotIntact = (OPS.rosterSnapshot || []).length === 4;  // history immutable
  out.replay1 = replay();                                    // Blue, Coral, Dawn
  // RC1c: a newcomer imported and removed before seating â†’ no events.
  forgeImport(mkFile(party(['Ghost']))); await tick();
  forgeDropPC(ROSTER.findIndex(p => p.name === 'Ghost'));
  out.rc1c = !evs('join').some(e => e.who === 'Ghost') && !evs('depart').some(e => e.who === 'Ghost');
  // RC4: removing a combat SEAT only is housekeeping â€” no departure event.
  const seat = OPS.combat.findIndex(c => c.src === 'pc' && c.name === 'Blue');
  OPS.combat.splice(seat, 1); opsSave();                     // the rail's own removal path
  show('ops'); opsParty();                                   // reseat
  out.rc4 = !evs('depart').some(e => e.who === 'Blue') && !evs('join').some(e => e.who === 'Blue');
  // RC3: export before any seating, in a fresh pre-roster session.
  OPS = opsBlank(); OPS.rosterSnapshot = []; OPS.participants = [];
  const oc = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if ((this.href || '').startsWith('data:')) return; return oc.apply(this, arguments); };
  opsExport();
  HTMLAnchorElement.prototype.click = oc;
  out.rc3 = (OPS.rosterSnapshot || []).length === 3 && /stamped at export/.test(OPS.snapshotNote || '') && evs('join').length === 0;
  return out;
}, HELPERS);

ck('1. RC1a: one opening event, Add Party idempotent', r1.oneParty === true && r1.stamped === true);
ck('2. RC1a: the late joiner logs a join (with pid)', r1.joinExtra === true);
ck('3. RC1a: Amber AND Extra both depart; the opening snapshot stays history', r1.departs === 'Amber,Extra' && r1.snapshotIntact === true, `departs: ${r1.departs}`);
ck('4. RC1a: replay leaves Blue, Coral, Dawn', r1.replay1 === 'Blue,Coral,Dawn', r1.replay1);
ck('5. RC1c: an unseated newcomer leaves no trace', r1.rc1c === true);
ck('6. RC4: a combat-seat removal is housekeeping â€” no depart, no re-join', r1.rc4 === true);
ck('7. RC3: export-time stamp stays honest with no fabricated arrivals', r1.rc3 === true);

// ---- Block 2: RC1b (reload persistence) ----
const r2a = await page.evaluate(async (H) => {
  const {mkFile,tick,evs,replay,party}=eval(H);
  localStorage.clear(); ROSTER = []; TRAY = []; OPS = opsBlank(); opsSave();
  show('forge');
  forgeImport(mkFile(party(['Amber', 'Blue', 'Coral', 'Dawn']))); await tick();
  show('ops'); opsParty();
  show('forge'); forgeImport(mkFile(party(['Extra']))); await tick();
  show('ops'); opsParty();
  return { joins: OPS.events.filter(e => e.kind === 'join').length };
}, HELPERS);
await page.reload({ waitUntil: 'load' });
const r2b = await page.evaluate(async (H) => {
  const {mkFile,tick,evs,replay,party}=eval(H); const out = {};
  show('ops'); opsParty(); opsParty();                       // RC1b: twice after reload
  out.joins = evs('join').length;                            // still exactly 1 (Extra)
  show('forge'); forgeDropPC(ROSTER.findIndex(p => p.name === 'Extra'));
  out.departs = evs('depart').filter(e => e.who === 'Extra').length;  // exactly 1
  localStorage.clear();
  return out;
}, HELPERS);
ck('8. RC1b: reload + Add Party twice mints no new joins; one departure for Extra', r2a.joins === 1 && r2b.joins === 1 && r2b.departs === 1, `joins ${r2a.joins}â†’${r2b.joins}, departs ${r2b.departs}`);

// ---- Block 3: RC2a + RC2b (same names, distinct ids; rename) ----
const r3 = await page.evaluate(async (H) => {
  const {mkFile,tick,evs,replay,party}=eval(H); const out = {};
  localStorage.clear(); ROSTER = []; TRAY = []; OPS = opsBlank();
  show('forge');
  forgeImport(mkFile([{ id: 'A', name: 'Amber', classes: [{ name: 'Fighter', level: 5 }] }])); await tick();
  show('ops'); opsParty();
  show('forge');
  forgeImport(mkFile([{ id: 'B', name: 'Amber', classes: [{ name: 'Fighter', level: 5 }] }])); await tick();
  show('ops'); opsParty();
  out.joinB = evs('join').length === 1;                      // B joins once
  const pidB = ROSTER.find(p => p.cgid === 'B').pid;
  // RC2b: rename B via reimport, set combat state on A, then drop B.
  const seatA = OPS.combat.find(c => c.src === 'pc' && c.pid !== pidB);
  if (seatA) { seatA.init = 17; seatA.hp = 19; }
  show('forge');
  forgeImport(mkFile([{ id: 'B', name: 'Amber the Second', classes: [{ name: 'Fighter', level: 6 }] }])); await tick();
  out.noPhantom = evs('join').length === 1;                  // the rename is not a join
  forgeDropPC(ROSTER.findIndex(p => p.cgid === 'B'));
  const d = evs('depart');
  out.departB = d.length === 1 && d[0].pid === pidB && d[0].who === 'Amber the Second';
  out.replay = replay();                                     // Amber (A) remains
  out.aState = seatA && seatA.init === 17 && seatA.hp === 19;
  // RC2c: a legacy session (no participants, snapshot without pids) reconstructs.
  OPS.participants = undefined;
  OPS.rosterSnapshot = [{ name: 'Old' }, { name: 'Twin' }, { name: 'Twin' }];
  OPS.events = [{ seq: 1, kind: 'depart', who: 'Old' }];
  const parts = opsParticipants();
  out.rc2c = parts.filter(x => x.name === 'Twin').length === 2 && !parts.some(x => x.name === 'Old');
  // RC5 (v0.9.10, her fourth letter): a v0.9.8-era pid-less departure must
  // resolve against a snapshot entry that HAS a pid (unique name), while an
  // ambiguous name still resolves nothing.
  OPS.participants = undefined;
  OPS.rosterSnapshot = [{ pid: 'pA', name: 'Amber' }];
  OPS.events = [{ seq: 1, kind: 'join', who: 'Extra', pid: 'pE' }, { seq: 2, kind: 'depart', who: 'Amber' }];
  const p5 = opsParticipants();
  out.rc5 = p5.length === 1 && p5[0].name === 'Extra';
  OPS.participants = undefined;
  OPS.rosterSnapshot = [{ pid: 'p1', name: 'Twin' }, { pid: 'p2', name: 'Twin' }];
  OPS.events = [{ seq: 1, kind: 'depart', who: 'Twin' }];
  out.rc5b = opsParticipants().length === 2;   // ambiguous: nobody arbitrarily removed
  localStorage.clear();
  return out;
}, HELPERS);
ck('9. RC2a: the second Amber joins once; the departure names the actual id', r3.joinB === true && r3.departB === true);
ck('10. RC2a/b: replay leaves the other Amber; her combat state intact; rename â‰  join', r3.replay === 'Amber' && r3.aState === true && r3.noPhantom === true, `replay: ${r3.replay}`);
ck('11. RC2c: a legacy session reconstructs without invented attribution', r3.rc2c === true);
ck('12. RC5: a pid-less legacy departure resolves by unique name across pids', r3.rc5 === true);
ck('13. RC5: an ambiguous legacy departure removes nobody', r3.rc5b === true);
ck('14. zero console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
