/* DE NAAM VAN EEN PERSONEELSLID STAAT IN DE KLUIS (server/accounts/staff-naam.js).

   supplier_staff hield de echte naam van medewerkers leesbaar, naast hun member_id.
   Daarmee was een codenaam via zijn werkplek terug te voeren op een mens, in rtg.db en
   in elke back-up ervan. De naam staat nu gezegeld aan zijn eigen rij.

   WAT HIER NIET MAG SNEUVELEN
   1. een nieuwe naam staat op geen enkel moment leesbaar op schijf, en wie personeel
      opvraagt merkt daar niets van;
   2. een verplaatste naam gaat niet open, en het blob komt nooit in een rooster;
   3. een oude, leesbare rij blijft werken en gaat bij zijn eerste schrijfactie de
      kluis in, zonder dat de oude tekst in de vrije ruimte van het bestand blijft;
   4. `npm run kluisbeheer` telt die rijen, zet ze om, en daarna is de oude tekst ook
      echt weg: SQLite laat hem anders staan. Lukt dat niet, of gaat een naam niet open,
      dan zegt het dat en is het geen succes;
   5. een nieuwe sleutel neemt de namen mee;
   6. een crash tussen de rij en zijn zegel laat geen medewerker zonder naam achter.

   Alles draait op een echte rtg.db; het beheer en de crash in echte processen.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
     een lezer zonder open() (listStaff)                     toets 1, 2, 4, 5
     een naam die niet opengaat toont het blob               toets 2
     de binding zonder de tabel (gebonden.js)                toets 2
     geschreven() zonder herzegel                            toets 3 (alle zeven)
     zonder PRAGMA secure_delete (index.js)                  toets 3 (zes van de zeven)
     migreer() slaat supplier_staff over                     toets 4, 4b, 5
     ruimOp() zonder VACUUM                                  toets 4, 4b
     ruimOp() die een bezette WAL verzwijgt                  toets 4b
     een onleesbare naam overschrijven, of een nette uitgang
       geven terwijl er een staat                            toets 4c
     zwijgen over RTG_VAULT_RING bij een nieuwe sleutel      toets 5
     voegToe() zonder savepoint                              toets 6
     ... en met de naam leesbaar in de INSERT                toets 1, 6
     een mislukte rij die zijn savepoint open laat           toets 6b
   Alleen de naam leesbaar in de INSERT, met savepoint, blijft groen: dan staat de rij
   pas gezegeld in de WAL. De lege plek is daar de tweede grendel.

   Draai: node --test test/personeelsnaam.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

const WORTEL = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-personeelsnaam-'));
const ENV = { ...process.env, NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1', SMTP_URL: '', DATABASE_URL: '', PG_URL: '',
  RTG_VAULT_KEY: '', RTG_SECRET_KEY: '', RTG_VAULT_RING: '', NODE_NO_WARNINGS: '1' };
Object.assign(process.env, ENV, { RTG_DATA_DIR: path.join(TMP, 'eigen') });

const accounts = require('../server/accounts');
accounts.init();
const S = require('../server/accounts/state');
const gebonden = require('../server/accounts/gebonden');
const { MERK2 } = gebonden;

test.after(() => { S.db.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

const map = naam => { const d = path.join(TMP, naam); fs.mkdirSync(d, { recursive: true }); return d; };
function node(args, dir, extra = {}) {
  const r = spawnSync(process.execPath, args, { cwd: WORTEL, encoding: 'utf8', timeout: 60000,
    env: { ...ENV, RTG_DATA_DIR: dir, ...extra } });
  return { ...r, uit: r.stdout + r.stderr };
}
const beheer = (dir, ...vlaggen) => node(['scripts/kluisbeheer.js', ...vlaggen], dir);
// Hoe vaak staat deze tekst in de bytes van rtg.db en wat er naast ligt?
function treffers(dir, tekst) {
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    const b = fs.readFileSync(path.join(dir, f));
    for (let i = b.indexOf(tekst); i >= 0; i = b.indexOf(tekst, i + 1)) n++;
  }
  return n;
}
const kaal = id => S.db.prepare('SELECT name FROM supplier_staff WHERE id = ?').get(id).name;

test('1. een nieuwe naam staat nergens leesbaar op schijf, en elke lezer geeft hem gewoon terug', async () => {
  const lid = await accounts.createUser({ email: 'ploeg@proef.test', password: 'geheim12', tier: 'rtg', realName: 'Iemand' });
  const eigenaar = await accounts.createUser({ email: 'baas@proef.test', password: 'geheim12', tier: 'rtg', realName: 'Iemand' });
  const wie = 'Zilvermeeuw Vandaele';
  const a = await accounts.createStaff({ supplierCode: 'naam', name: wie, pin: '1234' });
  const b = accounts.createStaffSync({ supplierCode: 'NAAM', name: wie, pin: '1234' });
  const c = accounts.createStaffZaai({ supplierCode: 'NAAM', name: wie, pin: '1234' });
  const d = accounts.createAccountStaff({ supplierCode: 'NAAM', name: wie, memberId: Number(lid.id) });
  const e = await accounts.maakEigenaarEenmaal({ supplierCode: 'NAAM', name: wie, memberId: Number(eigenaar.id) });
  const f = await accounts.maakEigenaarEenmaal({ supplierCode: 'NAAM', name: wie, memberId: Number(eigenaar.id) });
  assert.equal(f.id, e.id, 'de tweede keer dezelfde plek');

  for (const s of [a, b, c, d, e]) assert.ok(kaal(s.id).startsWith(MERK2), 'gezegeld aan zijn rij');
  assert.equal(treffers(process.env.RTG_DATA_DIR, 'Zilvermeeuw'), 0, 'ook niet in de WAL');

  const los = await accounts.createStaff({ supplierCode: 'LOS', name: wie, pin: '1234' });
  const lezers = { a, b, c, d, e, f,
    getStaffById: accounts.getStaffById(a.id), getStaffByIdAny: accounts.getStaffByIdAny(a.id),
    staffByMember: accounts.staffByMember('NAAM', lid.id), staffPositions: accounts.staffPositions(lid.id)[0],
    verifyStaffPin: await accounts.verifyStaffPin(a.id, '1234'), setStaffPin: await accounts.setStaffPin(a.id, '5678'),
    setStaffMember: accounts.setStaffMember(los.id, null), claimStaffMember: accounts.claimStaffMember(los.id, lid.id, 'rtg'),
    publicStaff: accounts.publicStaff(a) };
  accounts.deactivateStaff(b.id);
  lezers.activateStaff = accounts.activateStaff(b.id);
  for (const [naam, rij] of Object.entries(lezers)) assert.equal(rij && rij.name, wie, naam);
  assert.deepEqual(accounts.listStaff('naam').map(s => s.name), Array(5).fill(wie));
});

test('2. een verplaatste naam gaat niet open en het blob komt nergens terecht', async () => {
  const a = accounts.createStaffZaai({ supplierCode: 'RUIL', name: 'Anna Aalders', pin: '1234' });
  const b = accounts.createStaffZaai({ supplierCode: 'RUIL', name: 'Bram Bakker', pin: '1234' });
  const lid = await accounts.createUser({ email: 'ruil@proef.test', password: 'geheim12', tier: 'rtg', realName: 'Carla Cohen' });
  assert.ok(accounts.getStaffById(lid.id), 'er is een medewerker met hetzelfde nummer als het lid');
  const vanLid = S.db.prepare('SELECT enc_name FROM users WHERE id = ?').get(lid.id).enc_name;
  const zet = S.db.prepare('UPDATE supplier_staff SET name = ? WHERE id = ?');
  for (const [id, blob] of [[b.id, kaal(a.id)], [Number(lid.id), vanLid]]) {
    zet.run(blob, id);
    assert.equal(accounts.getStaffById(id).name, 'Medewerker ' + id);
  }
  assert.deepEqual(accounts.listStaff('RUIL').map(s => s.name), ['Anna Aalders', 'Medewerker ' + b.id]);
  // Ook zelfde kolom en zelfde nummer is niet genoeg: de tabel hoort bij de plek.
  assert.equal(gebonden.lees('name', { id: 7, name: gebonden.zegel('name', 7, 'Dirk', 'users') }, 'supplier_staff'), null);
});

/* Elke schrijfactie op een rij van voor deze wijziging. In een eigen proces met een
   eigen, kleine rtg.db: zo telt de vrije ruimte in het bestand echt mee. */
const SCHRIJVERS = {
  setStaffPin: 'await a.setStaffPin(1, "5678")', deactivateStaff: 'a.deactivateStaff(1)',
  activateStaff: 'a.activateStaff(2)', setStaffMember: 'a.setStaffMember(1, 41, "rtg")',
  claimStaffMember: 'a.claimStaffMember(1, 41, "rtg")', releaseStaffMember: 'a.releaseStaffMember(3, 77)',
  deactivateStaffVanZaak: 'a.deactivateStaffVanZaak("OUD")'
};
const OUDE_RIJEN = `const { DatabaseSync } = require('node:sqlite');
  const oud = new DatabaseSync(process.env.RTG_DATA_DIR + '/rtg.db');
  const zet = oud.prepare("INSERT INTO supplier_staff (supplier_code, name, pin_hash, role, active, created_at, member_id) VALUES ('OUD', ?, 'x', 'staff', ?, 'x', ?)");`;
for (const [naam, schrijf] of Object.entries(SCHRIJVERS)) {
  test('3. een oude leesbare rij gaat bij ' + naam + ' de kluis in', () => {
    const dir = map('oud-' + naam), id = naam === 'activateStaff' ? 2 : naam === 'releaseStaffMember' ? 3 : 1;
    const r = node(['-e', `(async () => {
      const a = require('./server/accounts'); a.init(); ${OUDE_RIJEN}
      zet.run('Zilvermeeuw Een', 1, null); zet.run('Zilvermeeuw Twee', 0, null); zet.run('Zilvermeeuw Drie', 1, 77);
      oud.close(); a.checkpoint();
      const voor = [1, 2, 3].map(i => a.getStaffByIdAny(i).name);
      ${schrijf};
      const S = require('./server/accounts/state');
      const kaal = S.db.prepare('SELECT name FROM supplier_staff WHERE id = ${id}').get().name;
      const na = a.getStaffByIdAny(${id}).name;
      a.checkpoint();
      console.log(JSON.stringify({ voor, kaal, na }));
    })()`], dir);
    assert.equal(r.status, 0, r.uit);
    const { voor, kaal: opSchijf, na } = JSON.parse(r.stdout);
    assert.deepEqual(voor, ['Zilvermeeuw Een', 'Zilvermeeuw Twee', 'Zilvermeeuw Drie'], 'oude rijen lezen gewoon');
    assert.equal(na, voor[id - 1]);
    assert.ok(opSchijf.startsWith(MERK2), 'na de schrijfactie gezegeld');
    assert.equal(treffers(dir, voor[id - 1]), 0, 'de oude tekst staat niet meer in het bestand');
  });
}

/* Een installatie van voor deze wijziging, met een verleden: rijen die groeiden,
   verhuisden en verdwenen. Precies daar laat SQLite tekst achter. */
function oudeInstallatie(dir) {
  const r = node(['-e', `const a = require('./server/accounts'); a.init(); ${OUDE_RIJEN}
    oud.exec('BEGIN'); for (let i = 1; i <= 400; i++) zet.run('Zilvermeeuw ' + i, 1, i); oud.exec('COMMIT');
    oud.exec("UPDATE supplier_staff SET func = 'Bediening en bar' WHERE id % 3 = 0; DELETE FROM supplier_staff WHERE id % 5 = 0");
    oud.close(); a.checkpoint();
    a.createUserSync({ email: 'oud@proef.test', password: 'geheim12', tier: 'rtg', realName: 'Een Lid' });`], dir);
  assert.equal(r.status, 0, r.uit);
}
const namenVan = dir => JSON.parse(node(['-e', `const a = require('./server/accounts'); a.init();
  console.log(JSON.stringify(a.listStaff('OUD').map(s => s.id + ':' + s.name)))`], dir).stdout);
const VERWACHT = Array.from({ length: 400 }, (_, i) => i + 1).filter(i => i % 5).map(i => i + ':Zilvermeeuw ' + i);

test('4. kluisbeheer telt de leesbare namen, zet ze om en laat geen resten achter', () => {
  const dir = map('beheer');
  oudeInstallatie(dir);
  const stand = beheer(dir);
  assert.equal(stand.status, 0, stand.uit);
  assert.match(stand.stdout, /321 rijen \| 1 gebonden, 320 ongebonden \(320 zonder versleuteling\)/);
  assert.match(stand.stdout, /320 leesbaar in de database, dus ook in elke back-up/);
  assert.ok(treffers(dir, 'Zilvermeeuw') > 320, 'er staat meer in het bestand dan de levende rijen');

  const omzetten = beheer(dir, '--migreer');
  assert.equal(omzetten.status, 0, omzetten.uit);
  assert.match(omzetten.stdout, /320 rij\(en\) herzegeld, 320 kolom\(men\)/);
  assert.match(omzetten.stdout, /na: +321 rijen \| 321 gebonden, 0 ongebonden/);
  assert.equal(treffers(dir, 'Zilvermeeuw'), 0, 'geen enkele rest, ook niet van gewiste rijen');
  assert.deepEqual(namenVan(dir), VERWACHT, 'en elke naam leest gewoon terug');
  assert.match(beheer(dir, '--migreer').stdout, / 0 rij\(en\) herzegeld/, 'een tweede keer is er niets te doen');
});

test('4b. leest een ander proces mee, dan zegt kluisbeheer dat de resten er nog staan', () => {
  const dir = map('meelezer');
  oudeInstallatie(dir);
  const lezer = new DatabaseSync(path.join(dir, 'rtg.db'));
  lezer.exec('BEGIN'); lezer.prepare('SELECT COUNT(*) FROM supplier_staff').get();
  const bezet = beheer(dir, '--migreer');
  assert.equal(bezet.status, 1, 'werk dat open staat is geen succes');
  assert.match(bezet.stdout, /NIET opgeruimd: in rtg\.db staan nog resten/);
  lezer.exec('COMMIT'); lezer.close();
  assert.equal(beheer(dir, '--migreer').status, 0);
  assert.equal(treffers(dir, 'Zilvermeeuw'), 0);
});

test('4c. een naam die met geen sleutel opengaat blijft staan, en is geen succes', () => {
  const dir = map('verplaatst');
  oudeInstallatie(dir);
  assert.equal(beheer(dir, '--migreer').status, 0);
  const db = new DatabaseSync(path.join(dir, 'rtg.db'));
  const lees = id => db.prepare('SELECT name FROM supplier_staff WHERE id = ?').get(id).name;
  db.prepare('UPDATE supplier_staff SET name = ? WHERE id = 1').run(lees(2));   // de naam van een ander
  for (const vlaggen of [[], ['--migreer']]) {
    const r = beheer(dir, ...vlaggen);
    assert.equal(r.status, 1, r.uit);
    assert.match(r.stdout, /LET OP: 1 rij\(en\) gaan met GEEN enkele sleutel open/);
    assert.equal(lees(1), lees(2), 'niet aangeraakt');
  }
  db.close();
});

test('5. een nieuwe sleutel neemt de namen mee, en van de oude waarde blijft niets over', () => {
  const dir = map('rotatie');
  oudeInstallatie(dir);
  assert.equal(beheer(dir, '--migreer').status, 0);
  const lees = () => { const d = new DatabaseSync(path.join(dir, 'rtg.db'), { readOnly: true });
    const r = d.prepare('SELECT name FROM supplier_staff ORDER BY id').all().map(x => x.name); d.close(); return r; };
  const oud = lees();
  const rotatie = beheer(dir, '--roteer');
  assert.equal(rotatie.status, 0, rotatie.uit);
  assert.match(rotatie.stdout, /321 rij\(en\) herzegeld/);
  assert.match(rotatie.stdout, /na: .* 0 op een oude sleutel \| 2 sleutel\(s\)/);
  assert.deepEqual(namenVan(dir), VERWACHT);
  // Alleen de nieuwe sleutel: dan mag er geen naam meer op de oude staan.
  const nieuwste = fs.readFileSync(path.join(dir, 'vault.ring'), 'utf8').split('\n')[0];
  const enkel = node(['-e', `const a = require('./server/accounts'); a.init();
    require('./server/accounts/state').RING = [Buffer.from('${nieuwste}', 'hex')];
    console.log(JSON.stringify(a.listStaff('OUD').map(s => s.id + ':' + s.name)))`], dir);
  assert.deepEqual(JSON.parse(enkel.stdout), VERWACHT);
  assert.equal(oud.filter(blob => treffers(dir, blob)).length, 0, 'de waarden op de oude sleutel staan niet meer in het bestand');
  const ring = fs.readFileSync(path.join(dir, 'vault.ring'), 'utf8').trim().split('\n').join(',');
  assert.match(node(['scripts/kluisbeheer.js', '--roteer'], dir, { RTG_VAULT_RING: ring }).stdout,
    /LET OP: RTG_VAULT_RING staat in de omgeving en gaat voor dat bestand/, 'anders opent de volgende start de namen niet');
});

test('6. een crash tussen de rij en zijn zegel laat geen medewerker zonder naam achter', () => {
  const dir = map('crash');
  const maak = `const a = require('./server/accounts'); a.init();`;
  const r = node(['-e', maak + `const g = require('./server/accounts/gebonden'), echt = g.zegel;
    g.zegel = (...x) => { if (x[3] === 'supplier_staff') process.kill(process.pid, 'SIGKILL'); return echt(...x); };
    a.createStaffZaai({ supplierCode: 'CRASH', name: 'Zilvermeeuw', pin: '1234' });`], dir);
  assert.equal(r.signal, 'SIGKILL', r.uit);
  const na = node(['-e', maak + `const S = require('./server/accounts/state');
    const rijen = S.db.prepare('SELECT COUNT(*) AS n FROM supplier_staff').get().n;
    const s = a.createStaffZaai({ supplierCode: 'CRASH', name: 'Zilvermeeuw', pin: '1234' });
    console.log(JSON.stringify([rijen, s.name, a.listStaff('CRASH').length]));`], dir);
  assert.deepEqual(JSON.parse(na.stdout), [0, 'Zilvermeeuw', 1]);
  assert.equal(treffers(dir, 'Zilvermeeuw'), 0);
});

test('6b. mislukt een nieuwe rij, dan staat wat daarna komt gewoon op schijf', () => {
  const g = { supplierCode: 'DUBBEL', name: 'Zilvermeeuw', pin: '1234', memberId: 4242 };
  accounts.createStaffZaai(g);
  assert.throws(() => accounts.createStaffZaai(g), /UNIQUE/, 'een lid heeft maar een plek per zaak');
  const na = accounts.createStaffZaai({ ...g, memberId: 4243 });
  // Een andere verbinding ziet alleen wat echt is vastgelegd.
  const ander = new DatabaseSync(path.join(process.env.RTG_DATA_DIR, 'rtg.db'), { readOnly: true });
  const ids = ander.prepare("SELECT id FROM supplier_staff WHERE supplier_code = 'DUBBEL' ORDER BY id").all().map(r => r.id);
  ander.close();
  assert.equal(ids.length, 2);
  assert.ok(ids.includes(na.id));
});
