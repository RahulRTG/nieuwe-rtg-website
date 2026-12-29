/* ============================================================================
   HET ARCHIEF LIGT NIET LEESBAAR NAAST DE KLUIS, EN ER RAAKT GEEN REGEL ZOEK.

   Afgeronde tickets en afgekapte boekingen stonden als platte JSON in archief/:
   adres, allergie en zorgverzoek van een gast, naast een database die met
   RTG_ENC_KEY wel versleuteld is. server/archiefregels.js verzegelt elke regel,
   en zet om wat er van voor de sleutel nog ligt.

   Wat hier niet mag breken:
   1. met een sleutel staat er geen woord van een record op schijf, ook niet in de
      dagback-up; zonder sleutel verandert er geen byte;
   2. wat verzegeld is en niet opengaat wordt gemeld -- een keer per bestand, met
      een aantal en zonder inhoud -- en de rest komt gewoon terug;
   3. een regel die door een crash half is gebleven kost het volgende record niet;
   4. omvallen op het slechtste moment, of een ander proces dat er intussen in
      schrijft, kost geen record.

   Alles hieronder draait op echte bestanden. De crashes zijn echte SIGKILLs in een
   echt proces, en het andere proces is er ook een: de haken in PRELOAD bepalen
   alleen WANNEER.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
     voegToe zonder kluis.versleutel                          toets 1, 4, 5, 6, 10
     geen verzegel() voor de kopie in opzet/backup.js         toets 2, 3
     de vlootregel in opzet/backup.js weg                     toets 3
     lees() telt niet wat dicht is                            toets 4, 5, 10
     ... of alleen wat de kluis zelf weigert                  toets 4
     ... of meldt per regel in plaats van per bestand         toets 4, 5
     een halve regel niet afgesloten, of zonder het merk      toets 6
     een restje van een omgevallen proces blijft liggen, of
       gaat al weg terwijl het nog vers is                    toets 7
     geen controle op inode en grootte voor de wissel         toets 8 (tijdens)
     de rest uit het oude bestand niet nalopen                toets 8 (vlak-voor-de-wissel)
     schrijfRegels die niet terugkijkt naar de naam           toets 8 (net-geopend)
     de vergelijking met het oude bestand weg                 toets 9
     verzegel() ook zonder sleutel                            toets 11
     een van de drie meldingen "is niet te lezen" weg         toets 12

   Draai: node --test test/archiefregels.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SLEUTEL = crypto.randomBytes(32).toString('hex');
const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-archiefregels-'));
process.env.RTG_ENC_KEY = SLEUTEL;
process.env.RTG_DATA_DIR = path.join(TMP, 'proces');
delete process.env.RTG_BACKUP_DIR;
delete process.env.RTG_DOMAINS;
fs.mkdirSync(process.env.RTG_DATA_DIR);
test.after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

const regels = require('../server/archiefregels');
const maakArchief = require('../server/archief');
const maakBackup = require('../server/opzet/backup');

const DAGEN = n => new Date(Date.now() - n * 86400000).toISOString();
const MARKERS = ['Naaldengracht 17-MARKER', 'MARKER-pinda-allergie', 'MARKER-rolstoel'];
const ticket = (ref, at) => ({ ref, supplierCode: 'KIKUNOI', status: 'bezorgd', paid: true, total: 16,
  at: at || DAGEN(100), adres: MARKERS[0], allergyNote: MARKERS[1], zorg: { nota: MARKERS[2] } });
const MAAND = DAGEN(100).slice(0, 7);

let teller = 0;
function wereld() {
  const dir = path.join(TMP, 'w' + (++teller));
  const map = path.join(dir, 'archief');
  fs.mkdirSync(map, { recursive: true });
  const db = { data: { orders: [] }, writable: true, leider: true };
  const archief = maakArchief({ db, save() {}, DATA_DIR: dir });
  const bestand = path.join(map, 'orders-' + MAAND + '.jsonl');
  return { dir, map, db, archief, bestand,
    refs: ook => [...archief.leesAlles(ook)].map(o => o.ref),
    plat: records => fs.writeFileSync(bestand, records.map(r => JSON.stringify(r)).join('\n') + '\n'),
    backup: () => maakBackup({ fs, path, DATA_DIR: dir, db, accounts: { checkpoint() {} },
      checkpointSqlite() {}, checkpointGrootboek() {} }).backupData() };
}
function* bestandenIn(dir) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) yield* bestandenIn(p); else yield p;
  }
}
const leesbaarIn = (dir, woorden = MARKERS) => [...bestandenIn(dir)]
  .filter(f => woorden.some(w => fs.readFileSync(f).includes(w))).map(f => path.relative(dir, f));
/* Wat er intussen op de console kwam. */
function gemeld(werk) {
  const uit = [], echt = console.warn;
  console.warn = (...a) => uit.push(a.join(' '));
  try { return { uit, waarde: werk() }; } finally { console.warn = echt; }
}

/* Een ander proces, met dezelfde sleutel (of een die je meegeeft). HAAK zegt bij
   welke stap het omvalt of een derde proces ertussen laat. */
const PRELOAD = path.join(TMP, 'haak.js');
fs.writeFileSync(PRELOAD, `
const fs = require('fs'), { execFileSync } = require('child_process');
const haak = process.env.HAAK || '', eens = {};
const valOm = () => { process.kill(process.pid, 'SIGKILL'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10000); };
const ander = () => execFileSync(process.execPath, [process.env.ANDER], { env: { ...process.env, HAAK: '', NODE_OPTIONS: '' }, stdio: 'inherit' });
const nu = (naam, werk) => { if (haak === naam && !eens[naam]) { eens[naam] = 1; werk(); } };
const { renameSync, writeSync, fsyncSync, fstatSync } = fs;
fs.writeSync = (fd, b, van, lengte, plek) => {
  if (haak === 'half-geschreven' && !eens.half) { eens.half = 1; writeSync(fd, b, van, Math.floor(lengte / 2), plek); valOm(); }
  if (haak === 'schijf-liegt' && !eens.half) { eens.half = 1; b = Buffer.from(b); b[40] ^= 1; }
  return writeSync(fd, b, van, lengte, plek);
};
fs.fsyncSync = fd => { const u = fsyncSync(fd); nu('tijdens', ander); return u; };
fs.renameSync = (van, naar) => {
  nu('voor-de-wissel', valOm); nu('vlak-voor-de-wissel', ander);
  renameSync(van, naar);
  nu('na-de-wissel', valOm);
};
fs.fstatSync = (...a) => { const u = fstatSync(...a); nu('net-geopend', ander); return u; };
`);
function script(inhoud) {
  const f = path.join(TMP, 's' + (++teller) + '.js');
  fs.writeFileSync(f, 'const r = require(' + JSON.stringify(path.join(ROOT, 'server', 'archiefregels')) + ');\n' + inhoud);
  return f;
}
const zetOm = w => script('r.verzegel(' + JSON.stringify(w.map) + ');');
const schrijfBij = (w, ref) => script('r.voegToe(' + JSON.stringify(w.bestand) + ', [' + JSON.stringify(ticket(ref)) + ']);');
function draai(bestand, env, args = []) {
  const { NODE_OPTIONS, ...rest } = process.env;
  return spawnSync(process.execPath, ['--require', PRELOAD, bestand, ...args], { encoding: 'utf8', env: { ...rest, ...env } });
}

test('1. een afgerond ticket gaat verzegeld het archief in en komt er compleet weer uit', () => {
  const w = wereld();
  const tickets = [ticket('RTG-O-1'), ticket('RTG-O-2')];
  w.db.data.orders = [...tickets];
  assert.equal(w.archief.archiveerNu().verplaatst, 2);
  assert.deepEqual(leesbaarIn(w.dir), [], 'geen woord van het ticket op schijf');
  assert.equal(fs.readFileSync(w.bestand, 'utf8').trim().split('\n').length, 2, 'een regel per ticket, zodat bijschrijven kan blijven');
  assert.deepEqual([...w.archief.leesAlles()], tickets);
});

test('2. een oud plat archief blijft leesbaar en wordt voor de dagkopie een keer omgezet', async () => {
  const w = wereld();
  w.plat([ticket('OUD-1'), ticket('OUD-2')]);
  fs.writeFileSync(path.join(w.map, 'directBetalingen-afgekapt.jsonl'), JSON.stringify(ticket('STAART-1')) + '\n');
  assert.deepEqual(w.refs(), ['OUD-1', 'OUD-2'], 'plat gaat gewoon open');
  w.db.data.orders = [ticket('NIEUW-1')];
  w.archief.archiveerNu();
  assert.deepEqual(w.refs(), ['OUD-1', 'OUD-2', 'NIEUW-1'], 'plat en verzegeld door elkaar ook');

  assert.equal(await w.backup(), true);
  assert.deepEqual(leesbaarIn(w.dir), [], 'nergens leesbaar, ook niet in de dagkopie die er direct na kwam');
  assert.deepEqual(w.refs(), ['OUD-1', 'OUD-2', 'NIEUW-1'], 'en er is niets weg of verwisseld');
  assert.deepEqual([...regels.lees(path.join(w.map, 'directBetalingen-afgekapt.jsonl'), assert.fail)].map(o => o.ref), ['STAART-1']);
  assert.equal(fs.statSync(w.bestand).mode & 0o777, 0o600);

  const eerst = fs.readFileSync(w.bestand);
  assert.equal(await w.backup(), true);
  assert.ok(fs.readFileSync(w.bestand).equals(eerst), 'de tweede ronde raakt het bestand niet meer aan');
  assert.deepEqual(fs.readdirSync(w.map).sort(), ['directBetalingen-afgekapt.jsonl', path.basename(w.bestand)].sort(), 'en er blijft niets naast liggen');
});

test('3. in de vloot met een gedeelde map zet alleen de groep om die er ook in archiveert', () => {
  const w = wereld();
  w.plat([ticket('OUD-1')]);
  const ronde = path.join(TMP, 'ronde.js');
  fs.writeFileSync(ronde, `
const fs = require('fs'), path = require('path');
require(${JSON.stringify(path.join(ROOT, 'server', 'opzet', 'backup'))})({ fs, path, DATA_DIR: ${JSON.stringify(w.dir)}, db: { leider: true },
  accounts: { checkpoint() {} }, checkpointSqlite() {}, checkpointGrootboek() {} }).backupData().then(ok => process.exit(ok ? 0 : 1));`);
  const env = { DATABASE_URL: 'postgresql://niemand@127.0.0.1:1/niets', RTG_STORE: '' };
  assert.equal(draai(ronde, { ...env, RTG_DOMAINS: 'auth,member,social,zakelijk' }).status, 0);
  assert.equal(leesbaarIn(w.map).length, 1, 'een groep zonder kantoor blijft eraf');
  assert.equal(draai(ronde, { ...env, RTG_DOMAINS: 'office,techniek' }).status, 0);
  assert.deepEqual(leesbaarIn(w.map), [], 'de groep met het kantoor doet het');
});

test('4. wat niet opengaat wordt geteld en gemeld, zonder inhoud, en de rest komt terug', () => {
  const w = wereld();
  regels.voegToe(w.bestand, ['A', 'B', 'C', 'D'].map(r => ticket(r)));
  const rij = fs.readFileSync(w.bestand, 'utf8').split('\n');
  const stuk = (regel, plek) => regel.slice(0, plek) + (regel[plek] === 'A' ? 'B' : 'A') + regel.slice(plek + 1);
  rij[1] = stuk(rij[1], 60);     // een letter in de versleutelde tekst
  rij[2] = stuk(rij[2], 2);      // een letter in de markering: dan lijkt het platte tekst
  fs.writeFileSync(w.bestand, rij.join('\n'));

  const zinnen = [];
  const { uit, waarde } = gemeld(() => w.refs(z => zinnen.push(z)));
  assert.deepEqual(waarde, ['A', 'D']);
  assert.equal(uit.length, 1, 'een melding per bestand, niet per regel');
  assert.deepEqual(zinnen.length, 1, 'en wie leest krijgt dezelfde zin');
  assert.match(uit[0], /orders-.*\.jsonl: 2 regel\(s\) gaan niet open/);
  for (const m of [...MARKERS, 'RTGENC', rij[1].slice(8, 40)]) assert.ok(!uit[0].includes(m), 'geen inhoud in de melding');
});

test('5. met een andere sleutel, of zonder, is het archief niet stil leeg', () => {
  const w = wereld();
  regels.voegToe(w.bestand, [ticket('A'), ticket('B')]);
  const lezer = script('const u = []; const n = [...r.lees(' + JSON.stringify(w.bestand) + ', z => u.push(z))].length; console.log(JSON.stringify({ n, u }));');
  for (const sleutel of [crypto.randomBytes(32).toString('hex'), '']) {
    const { n, u } = JSON.parse(draai(lezer, { RTG_ENC_KEY: sleutel }).stdout);
    assert.equal(n, 0);
    assert.equal(u.length, 1);
    assert.match(u[0], /2 regel\(s\) gaan niet open/);
  }
});

test('6. een half geschreven regel wordt overgeslagen en kost het volgende record niet', () => {
  for (const aanzet of [() => {}, w => regels.voegToe(w.bestand, [ticket('EERST')])]) {
    const w = wereld();
    aanzet(w);
    const heel = path.join(w.map, 'heel');
    regels.voegToe(heel, [ticket('HALF')]);
    fs.appendFileSync(w.bestand, fs.readFileSync(heel, 'utf8').slice(0, 90));   // hier viel de stroom uit
    const voor = w.refs();
    const { uit, waarde } = gemeld(() => { regels.voegToe(w.bestand, [ticket('DAARNA')]); return w.refs(); });
    assert.deepEqual(waarde, [...voor, 'DAARNA']);
    assert.deepEqual(uit, [], 'een afgebroken regel is geen beschadiging');
  }
  // En de oude, platte vorm: de helft eraf, dan een sleutel erbij.
  const w = wereld();
  w.plat([ticket('EERST')]);
  fs.appendFileSync(w.bestand, JSON.stringify(ticket('HALF')).slice(0, 90));
  regels.voegToe(w.bestand, [ticket('DAARNA')]);
  assert.deepEqual(w.refs(), ['EERST', 'DAARNA']);
  assert.equal(regels.verzegel(w.map), 2, 'ook het halve record gaat in de kluis: er staat een adres in');
  assert.deepEqual(leesbaarIn(w.map), []);
  const { uit, waarde } = gemeld(() => w.refs());
  assert.deepEqual(waarde, ['EERST', 'DAARNA']);
  assert.deepEqual(uit, []);
});

for (const moment of ['half-geschreven', 'voor-de-wissel', 'na-de-wissel']) {
  test('7. omvallen tijdens het verzegelen (' + moment + ') kost niets', () => {
    const w = wereld();
    const refs = Array.from({ length: 40 }, (_, i) => 'T-' + i);
    w.plat(refs.map(r => ticket(r)));
    const val = draai(zetOm(w), { HAAK: moment });
    assert.equal(val.signal, 'SIGKILL', 'het proces is echt omgevallen: ' + val.stderr);
    assert.deepEqual(w.refs(), refs, 'direct daarna is alles leesbaar');
    const naast = fs.readdirSync(w.map).filter(n => n.endsWith('.om'));
    assert.equal(naast.length, moment === 'na-de-wissel' ? 0 : 1);
    for (const n of naast) assert.ok(!MARKERS.some(m => fs.readFileSync(path.join(w.map, n)).includes(m)), 'het restje is verzegeld');

    regels.verzegel(w.map);
    assert.deepEqual(leesbaarIn(w.map), []);
    assert.deepEqual(w.refs(), refs, 'de volgende ronde maakt het af');
    for (const n of naast) assert.ok(fs.existsSync(path.join(w.map, n)), 'een vers restje kan van een proces zijn dat nog bezig is');
    // Het restje van een omgevallen proces gaat weg zodra het oud genoeg is.
    for (const n of naast) fs.utimesSync(path.join(w.map, n), new Date(0), new Date(0));
    regels.verzegel(w.map);
    assert.deepEqual(fs.readdirSync(w.map), [path.basename(w.bestand)]);
  });
}

for (const [moment, eerst, ander, melding] of [
  ['tijdens', zetOm, schrijfBij, /een ander proces schreef er intussen in/],
  ['vlak-voor-de-wissel', zetOm, schrijfBij, null],
  ['net-geopend', w => schrijfBij(w, 'ERBIJ'), zetOm, null]
]) {
  test('8. een ander proces dat er intussen in schrijft (' + moment + ') raakt niets kwijt', () => {
    const w = wereld();
    w.plat([ticket('OUD-1'), ticket('OUD-2')]);
    const r = draai(eerst(w), { HAAK: moment, ANDER: ander(w, 'ERBIJ') });
    assert.equal(r.status, 0, r.stderr);
    if (melding) assert.match(r.stderr, melding);
    assert.deepEqual(w.refs(), ['OUD-1', 'OUD-2', 'ERBIJ']);
    regels.verzegel(w.map);
    assert.deepEqual(leesbaarIn(w.map), []);
    assert.deepEqual(w.refs(), ['OUD-1', 'OUD-2', 'ERBIJ']);
  });
}

test('9. klopt de verzegelde versie op schijf niet, dan blijft het oude bestand staan', () => {
  const w = wereld();
  w.plat([ticket('OUD-1'), ticket('OUD-2')]);
  const r = draai(zetOm(w), { HAAK: 'schijf-liegt' });
  assert.match(r.stderr, /staat nog leesbaar op schijf, verzegelen lukte niet/);
  assert.deepEqual(gemeld(() => w.refs()), { uit: [], waarde: ['OUD-1', 'OUD-2'] });
  assert.deepEqual(fs.readdirSync(w.map), [path.basename(w.bestand)], 'en de mislukte versie is weg');
});

test('10. de afgekapte staart van het grootboek gaat dezelfde weg', () => {
  const dir = path.join(TMP, 'staart');
  const kap = path.join(TMP, 'kap.js');
  fs.writeFileSync(kap, `
const { db } = require(${JSON.stringify(path.join(ROOT, 'server', 'db'))});
const { directBetalingenVoegToe } = require(${JSON.stringify(path.join(ROOT, 'server', 'db', 'tx'))});
// boekingen blijven sinds december 2026 altijd geladen; een directe betaling gaat wel over de rand
db.data = { orders: [], directBetalingen: [] };
for (let i = 0; i < 4; i++) directBetalingenVoegToe({ ref: 'RTG-C-' + i, note: ${JSON.stringify(MARKERS[1])}, at: new Date().toISOString() });
process.exit(0);`);
  const env = { RTG_DATA_DIR: dir, RTG_STORE: 'json', TX_DIRECTBETALINGEN_CAP: '2' };
  const r = draai(kap, env);
  assert.equal(r.status, 0, r.stderr);
  const bestand = path.join(dir, 'archief', 'directBetalingen-afgekapt.jsonl');
  assert.deepEqual([...regels.lees(bestand, assert.fail)].map(b => b.ref), ['RTG-C-0', 'RTG-C-1']);
  assert.deepEqual(leesbaarIn(path.join(dir, 'archief')), []);

  const lees = (args, sleutel = SLEUTEL) => draai(path.join(ROOT, 'scripts', 'archief.js'), { ...env, RTG_ENC_KEY: sleutel }, args);
  const los = lees(['directBetalingen-afgekapt.jsonl']);
  assert.equal(los.status, 0, los.stderr);
  assert.deepEqual(los.stdout.trim().split('\n').map(x => JSON.parse(x).note), [MARKERS[1], MARKERS[1]], 'met de hand terug te lezen');
  assert.match(lees([]).stdout, /directBetalingen-afgekapt\.jsonl\s+2 record/);
  assert.equal(lees([], 'een andere wachtzin').status, 1, 'en wat niet opengaat is geen nette uitgang');
});

test('11. zonder RTG_ENC_KEY blijft elke byte zoals hij was', () => {
  const w = wereld();
  const oud = Array.from({ length: 3 }, (_, i) => JSON.stringify(ticket('T-' + i))).join('\n') + '\n';
  fs.writeFileSync(w.bestand, oud);
  const nieuw = ticket('ERBIJ');
  const s = script('r.voegToe(' + JSON.stringify(w.bestand) + ', [' + JSON.stringify(nieuw) + ']); process.exit(r.verzegel(' + JSON.stringify(w.map) + '));');
  assert.equal(draai(s, { RTG_ENC_KEY: '' }).status, 0);
  assert.equal(fs.readFileSync(w.bestand, 'utf8'), oud + JSON.stringify(nieuw) + '\n');
});

test('12. een bestand of map die niet te lezen is, telt niet als een leeg archief', () => {
  const w = wereld();
  regels.voegToe(w.bestand, [ticket('A')]);
  const stuk = path.join(w.map, 'orders-2020-01.jsonl');
  fs.mkdirSync(stuk);   // ook voor root niet als bestand te lezen
  const zinnen = [];
  const { uit, waarde } = gemeld(() => w.refs(z => zinnen.push(z)));
  assert.deepEqual(waarde, ['A'], 'de andere maanden komen gewoon terug');
  assert.deepEqual(uit, ['[archief] ' + zinnen[0]]);
  assert.match(zinnen[0], /orders-2020-01\.jsonl is niet te lezen \(EISDIR\)/);

  fs.rmSync(w.map, { recursive: true });
  assert.deepEqual(gemeld(() => w.refs()), { uit: [], waarde: [] }, 'nog nooit gearchiveerd is geen storing');
  fs.writeFileSync(w.map, 'geen map');
  const lezen = gemeld(() => w.refs()), verzegelen = gemeld(() => regels.verzegel(w.map));
  assert.match(lezen.uit.join(), /de archiefmap is niet te lezen \(ENOTDIR\)/);
  assert.match(verzegelen.uit.join(), /archief is niet te lezen: ENOTDIR/);
});
