// _probe_gmf_rollcall.mjs — GMF v0.9.8: the lazy snapshot (Adam's row-2 gavel)
// + Astra's verification residuals (legacy cgid adoption, full-name identity).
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
const ck = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };

const r = await page.evaluate(async () => {
  const out = {};
  const mkFile = (payload) => ({ files: [new File([JSON.stringify(payload)], 'p.json', { type: 'application/json' })], value: '' });
  const tick = () => new Promise(res => setTimeout(res, 120));

  // The session predates the roster: blank session, empty snapshot.
  localStorage.clear(); ROSTER = []; TRAY = []; OPS = opsBlank();
  out.emptyAtStart = OPS.rosterSnapshot.length === 0;
  show('forge');
  document.getElementById('f-attrgen').checked = false; document.getElementById('f-tune').value = '0'; pmodsSave();
  const party = ['Amber', 'Blue', 'Coral', 'Dawn'].map((n, i) => ({ id: 'cg-' + i, name: n, classes: [{ name: 'Fighter', level: 5 }] }));
  forgeImport(mkFile(party)); await tick();

  // 1-2. The lazy stamp at Add Party + the roll-call event.
  show('ops'); opsParty();
  out.stamped = (OPS.rosterSnapshot || []).length === 4;
  out.partyEv = OPS.events.some(e => e.kind === 'party' && (e.data.members || []).length === 4);

  // 3. A later arrival logs a join.
  show('forge');
  document.getElementById('f-pcname').value = 'Easel'; document.getElementById('f-pclvl').value = 5; forgeAddPC();
  show('ops'); opsParty();
  out.joinEv = OPS.events.some(e => e.kind === 'join' && e.who === 'Easel');
  out.seats = OPS.combat.filter(c => c.src === 'pc').length;  // 5

  // 4. A drop of a roll-call member logs a departure.
  show('forge');
  const di = ROSTER.findIndex(p => p.name === 'Dawn'); forgeDropPC(di);
  out.departEv = OPS.events.some(e => e.kind === 'depart' && e.who === 'Dawn');

  // 5. The export fallback: an empty snapshot stamps at export with the note.
  OPS.rosterSnapshot = []; delete OPS.snapshotNote;
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if ((this.href || '').startsWith('data:')) return; return origClick.apply(this, arguments); };
  opsExport();
  HTMLAnchorElement.prototype.click = origClick;
  out.exportStamp = (OPS.rosterSnapshot || []).length === 4 && /stamped at export/.test(OPS.snapshotNote || '');

  // 6. Legacy adoption: a v0.9.5-style roster (no cgids) converges on reimport.
  ROSTER = ['Amber', 'Blue', 'Coral', 'Dawn'].map(n => ({ name: n, ecl: 5 }));  // raw legacy rows
  saveForge(); show('forge'); renderF();
  forgeImport(mkFile(party)); await tick();
  out.adoptN = ROSTER.length;                                    // 4, not 8
  out.adoptIds = ROSTER.every(p => p.cgid && p.cgid.startsWith('cg-'));
  out.adoptCR = partyCR();                                       // 5

  // 7. Two same-name legacy rows = ambiguous: the arrival appends instead.
  ROSTER = [{ name: 'Twin', ecl: 5 }, { name: 'Twin', ecl: 5 }]; saveForge(); renderF();
  forgeImport(mkFile([{ id: 'cg-t', name: 'Twin', classes: [{ name: 'Fighter', level: 5 }] }])); await tick();
  out.ambigN = ROSTER.length;                                    // 3 — never silently merged

  // 8. Full-name identity: 40-identical prefixes stay two members.
  ROSTER = []; saveForge(); renderF();
  const long = 'X'.repeat(40);
  forgeImport(mkFile([{ name: long + 'A', classes: [{ name: 'Fighter', level: 3 }] }, { name: long + 'B', classes: [{ name: 'Fighter', level: 7 }] }])); await tick();
  out.longN = ROSTER.length; out.longEcls = ROSTER.map(p => p.ecl).sort().join(',');
  localStorage.clear();
  return out;
});

ck('1. a pre-roster session stamps its roll call at Add Party', r.emptyAtStart === true && r.stamped === true);
ck('2. the roll call lands in the Chronicler as a party event', r.partyEv === true);
ck('3. a later arrival logs a join and takes a seat', r.joinEv === true && r.seats === 5, `seats ${r.seats}`);
ck('4. dropping a roll-call member logs a departure', r.departEv === true);
ck('5. export stamps an empty snapshot and says so honestly', r.exportStamp === true);
ck('6. a legacy v0.9.5 roster converges on reimport (4 members, ids adopted, CR 5)', r.adoptN === 4 && r.adoptIds === true && r.adoptCR === 5, `n ${r.adoptN}, CR ${r.adoptCR}`);
ck('7. two same-name legacy rows are ambiguous — the arrival appends', r.ambigN === 3, `n ${r.ambigN}`);
ck('8. 40-char-identical prefixes remain two members (full-name identity)', r.longN === 2 && r.longEcls === '3,7', `n ${r.longN} ecls ${r.longEcls}`);
ck('9. zero console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
