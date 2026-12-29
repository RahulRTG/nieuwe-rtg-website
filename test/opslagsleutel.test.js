/* HERSLEUTELEN MET scripts/opslagsleutel.js, op echte opslag en in echte processen.

   Het commando zegt aan het eind of een oude sleutel weg mag. Zegt het dat ten
   onrechte, dan is wat er nog onder lag voorgoed onleesbaar. Vandaar dat bijna elke
   toets hier over dat ene oordeel gaat:
   - elke opslagplaats komt mee, gevuld door haar eigen schrijver
     (test/lib/opslagsleutel-rit.js) en teruggelezen door haar eigen lezer;
   - halverwege afgebroken en hervat, met een SIGKILL midden in een transactie en
     midden in een map;
   - wat een app intussen schrijft, wint;
   - wat niet opengaat, een besloten wissing en een bewijsarchief blijven byte voor
     byte liggen, en het oordeel houdt er rekening mee;
   - wat het commando niet kent, telt als reden om de sleutel te houden.

   De kluis zelf staat in test/kluis-ring.test.js, de start met een nieuwe sleutel in
   test/opslagsleutel-start.test.js, PostgreSQL in test/opslagsleutel.pg.test.js.

   MUTATIES die zijn gedraaid (LAT.md regel 2) en die elk een toets laten zakken: de
   oude waarde uit de UPDATE; na een bladzijde stoppen; het contact binnenin, het
   versienummer, een wisplan, een onleesbaar dossier of een ontbrekende kluissleutel
   negeren; de vraag vlak voor het hernoemen weglaten (bestand, manifest, object);
   halve bestanden of de vorige geheugengeneratie laten liggen; een ongebonden bestand
   stil binden; onleesbaar, vreemd (kolom, bestand, binnenin, database eronder) of
   bewijs niet meetellen in het oordeel; als een andere gebruiker schrijven. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { kluisMet, kind, rit, opdracht, som, wachtOp, wedloop } = require('./lib/opslagsleutel-proef');

const A = 'opslagsleutel A die als wachtzin al jaren meegaat';
const B = crypto.randomBytes(32).toString('hex'), KWIJT = crypto.randomBytes(32).toString('hex');
const GEMIST = /ontbrekende oude sleutel in RTG_ENC_RING/;

/* De toetsen die op een exact moment willen ingrijpen, roepen de onderdelen van het
   commando hier aan; hun omgeving staat dus vast voordat ze geladen worden. */
const HIER = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opslagsleutel-hier-'));
test.after(() => fs.rmSync(HIER, { recursive: true, force: true }));
Object.assign(process.env, { RTG_DATA_DIR: HIER, RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '', REDIS_URL: '' });
const onderA = kluisMet(A), onderKwijt = kluisMet(KWIJT), onderB = kluisMet(B, A);
const rijen = require('../scripts/lib/opslagsleutel-rijen');
const bestanden = require('../scripts/lib/opslagsleutel-bestanden');

const verseMap = t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opslagsleutel-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
};
const omgeving = (map, sleutel, ring, store) => ({ ...process.env, RTG_DATA_DIR: map, RTG_STORE: store || 'sqlite',
  RTG_ENC_KEY: sleutel, RTG_ENC_RING: ring || '', NODE_NO_WARNINGS: '1' });

// Elk bestand in de map met zijn bytes; van SQLite niet de hulpbestanden, die raakt openen al aan.
function afdruk(map) {
  const uit = {};
  (function loop(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) loop(p);
      else if (!/-(wal|shm)$/.test(e.name)) uit[path.relative(map, p)] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  })(map);
  return uit;
}

// Uit de lijst van het commando zelf: een nieuwe plek moet door de rit gevuld worden, anders zakt dit.
const { TABELLEN, MAPPEN } = require('../scripts/lib/opslagsleutel-lijst');
const LIGT_IN = { tx_ledger: 'grootboek.db', ontvangsten: 'storingen.db' };
const mappen = MAPPEN.map(m => m.map + '/').filter(m => m !== 'geheugen/');
const PLEKKEN = {
  sqlite: [...TABELLEN.map(x => (LIGT_IN[x.tabel] || 'store.db') + ' ' + x.tabel), 'store.db kv: contact in hulpvragen', 'store.db kv: Steun-historie', ...mappen],
  json: ['storingen.db ontvangsten', 'db.json', 'db.json: contact in hulpvragen', 'db.json: Steun-historie', ...mappen],
  geheugen: ['storingen.db ontvangsten', 'geheugen/', 'geheugen/: contact in hulpvragen', 'geheugen/: Steun-historie', ...mappen]
};
for (const store of Object.keys(PLEKKEN)) test(store + ': alles gaat van sleutel A naar B, en daarna mag A weg', async t => {
  const map = verseMap(t), onder = (sleutel, ring) => omgeving(map, sleutel, ring, store);
  const vol = await rit(onder(A), 'vul');
  assert.equal(vol.status, 0, vol.fout);

  // alleen RTG_ENC_KEY vervangen, zoals het draaiboek het voorschreef: de start weigert
  const zonder = await rit(onder(B), 'lees');
  assert.equal(zonder.status, 3); assert.match(zonder.fout, GEMIST);

  // helemaal zonder sleutel: tellen kan, het antwoord is overal "onleesbaar"
  const voor = afdruk(map), kaal = await opdracht(onder(''));
  assert.equal(kaal.status, 1); assert.deepEqual([som(kaal, 0), som(kaal, 1)], [0, 0], kaal.tekst);
  assert.match(kaal.uit, /RTG_ENC_KEY staat niet in deze omgeving\.\n {2}Gooi geen enkele oude sleutel weg/);

  const stand = await opdracht(onder(B, A));
  assert.equal(stand.status, 1, stand.tekst);
  assert.match(stand.uit, /RTG_ENC_RING MOET BLIJVEN STAAN:\n {2}- \d+ waarde\(n\) onder een oude sleutel/);
  assert.deepEqual(Object.keys(stand.plek).sort(), [...PLEKKEN[store]].sort(), 'niet elke plek is gevuld of geteld');
  for (const [plek, p] of Object.entries(stand.plek)) assert.deepEqual([p[0], p[1] > 0, p[3]], [0, true, 0], plek + ': ' + p);
  assert.deepEqual(afdruk(map), voor, 'tellen heeft iets veranderd');

  const met = await rit(onder(B, A), 'lees');
  assert.equal(met.status, 0, met.fout);
  assert.deepEqual(met.inhoud, vol.inhoud, 'met A in de ring leest de app alles wat onder A is geschreven');

  const om = await opdracht(onder(B, A), '--hersleutel');
  assert.equal(om.status, 0, om.tekst);
  assert.match(om.uit, /RTG_ENC_RING mag leeg/);
  for (const [plek, p] of Object.entries(om.plek)) assert.deepEqual(p.slice(1), [0, 0, 0], plek);
  assert.ok(som(om, 0) >= som(stand, 1) + som(stand, 2), 'er zijn waarden verdwenen');
  // een bestand dat niet aan zijn naam vastzat, zit dat nu ook niet: of het op de goede plek ligt weet het commando niet
  assert.equal(fs.readFileSync(path.join(map, 'uploads', '8-1700000000000.png')).toString('latin1', 0, 7), 'RTGENC1');

  // nu zonder A: alles gaat open, en A opent er niets meer van
  const klaar = await opdracht(onder(B));
  assert.equal(klaar.status, 0, klaar.tekst); assert.match(klaar.uit, /RTG_ENC_RING is leeg en alles gaat open/);
  const na = await rit(onder(B), 'lees');
  assert.equal(na.status, 0, na.fout);
  assert.deepEqual(na.inhoud, vol.inhoud);
  const metA = await opdracht(onder(A));
  assert.equal(metA.status, 1); assert.deepEqual([som(metA, 0), som(metA, 1), som(metA, 2)], [0, 0, 0], metA.tekst);

  // opnieuw draaien verandert niets, en wat het commando schreef is alleen voor de eigenaar
  const stil = afdruk(map), weer = await opdracht(onder(B, A), '--hersleutel');
  assert.equal(weer.status, 0); assert.match(weer.uit, /^ {2}0 waarde\(n\) overgezet\.$/m);
  assert.deepEqual(afdruk(map), stil);
  for (const m of mappen) for (const n of fs.readdirSync(path.join(map, m)))
    assert.equal(fs.statSync(path.join(map, m, n)).mode & 0o777, 0o600, m + n);
});

test('twee keer hard afgebroken, in de database en tussen de bestanden, en daarna afgemaakt', async t => {
  const map = verseMap(t), env = omgeving(map, B, A), store = path.join(map, 'store.db'), uploads = path.join(map, 'uploads');
  const vol = await rit(omgeving(map, A), 'vul');
  assert.equal(vol.status, 0, vol.fout);

  /* 1. Op rij proef5 blijft de UPDATE rekenen, dus daar valt de SIGKILL: na een aantal
     vastgelegde rijen en midden in een open transactie. */
  const db = new DatabaseSync(store);
  db.exec("CREATE VIEW eindeloos AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT max(x) AS n FROM c;" +
    "CREATE TRIGGER hang BEFORE UPDATE ON kv WHEN NEW.key='proef5' BEGIN SELECT n FROM eindeloos; END");
  const stand = key => onderB.zegelstand(db.prepare('SELECT val FROM kv WHERE key=?').get(key).val);
  const een = kind(env, ['scripts/opslagsleutel.js', '--hersleutel']);
  await wachtOp(() => stand('proef4') === 'huidig');
  // proef4 ligt vast, dus wie nu het schrijfslot heeft, zit midden in proef5
  await wachtOp(() => { try { db.exec('BEGIN IMMEDIATE'); } catch { return true; } db.exec('ROLLBACK'); return false; });
  een.kill('SIGKILL');
  assert.equal((await een.klaar).signaal, 'SIGKILL');
  assert.equal(stand('proef5'), 'oud', 'de rij in de afgebroken transactie is niet teruggedraaid');
  assert.equal(stand('proef6'), 'oud');
  db.exec('DROP TRIGGER hang; DROP VIEW eindeloos'); db.close();

  const half = await opdracht(env);
  assert.equal(half.status, 1);
  assert.ok(half.plek['store.db kv'][0] > 0 && half.plek['store.db kv'][1] > 0, 'de stand is niet half: ' + half.plek['store.db kv']);
  assert.equal(som(half, 3), 0, half.tekst);
  assert.deepEqual((await rit(env, 'lees')).inhoud, vol.inhoud, 'halverwege leest de app niet alles');

  /* 2. Honderden bestanden, en de SIGKILL zodra de eerste over is. */
  const naam = i => '9-' + (1700000000000 + i) + '-y.png', veel = 600;
  for (let i = 0; i < veel; i++) fs.writeFileSync(path.join(uploads, naam(i)), onderA.versleutelBestand(Buffer.from('scan ' + i), naam(i)), { mode: 0o600 });
  const eerste = () => { try { return onderB.zegelstand(fs.readFileSync(path.join(uploads, naam(0))), naam(0)); } catch (e) { return 'weg'; } };
  const twee = kind(env, ['scripts/opslagsleutel.js', '--hersleutel']);
  for (const tot = Date.now() + 30000; eerste() !== 'huidig';) if (Date.now() > tot) { twee.kill('SIGKILL'); assert.fail('duurt te lang'); }
  twee.kill('SIGKILL');
  assert.equal((await twee.klaar).signaal, 'SIGKILL');
  // ook als de SIGKILL net naast een halfgeschreven bestand viel, moet zo'n bestand worden opgeruimd
  fs.writeFileSync(path.join(uploads, naam(1) + '.1-abcdef01.hersleutel'), 'half');
  const weerHalf = await opdracht(env);
  assert.deepEqual(weerHalf.plek['store.db kv'].slice(1), [0, 0, 0], 'de tweede ronde heeft de database niet afgemaakt');
  assert.ok(weerHalf.plek['uploads/'][0] > 0 && weerHalf.plek['uploads/'][1] > 0, 'de stand is niet half: ' + weerHalf.plek['uploads/']);

  const om = await opdracht(env, '--hersleutel');
  assert.equal(om.status, 0, om.tekst);
  assert.match(om.uit, /[12] half bestand\(en\) van een onderbroken ronde opgeruimd/);
  assert.deepEqual(fs.readdirSync(uploads).filter(n => n.endsWith('.hersleutel')), []);
  const na = await rit(omgeving(map, B), 'lees');
  assert.equal(na.status, 0, na.fout);
  for (let i = 0; i < veel; i++) { assert.equal(na.inhoud.bestand['uploads/' + naam(i)], 'scan ' + i); delete na.inhoud.bestand['uploads/' + naam(i)]; }
  assert.deepEqual(na.inhoud, vol.inhoud);
});

test('wat een app intussen in de database schrijft, blijft staan', async t => {
  const map = verseMap(t), bestand = path.join(map, 'x.db'), app = new DatabaseSync(bestand);
  t.after(() => app.close());
  app.exec('PRAGMA journal_mode=WAL; CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0);' +
    "CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER); INSERT INTO meta VALUES ('ver', 7);" +
    'CREATE TABLE tx_ledger (soort TEXT NOT NULL, ref TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (soort, ref))');
  const kant = rijen.sqliteKant(bestand, true);
  await wedloop({ kant, onderA, onderB, app: async (sql, p = []) => app.prepare(sql.replace(/\$\d+/g, '?')).all(...p) });
  await kant.sluit();
  assert.equal(app.prepare("SELECT ver FROM kv WHERE key='rtfos'").get().ver, 8);

  // En het commando zelf zegt het. Een trekker speelt de app: zodra O100 over is, staat er een andere O101.
  const later = onderKwijt.versleutel('later van de app');
  app.exec("CREATE TRIGGER app AFTER UPDATE ON tx_ledger WHEN NEW.ref='O100' BEGIN UPDATE tx_ledger SET data='" + later + "' WHERE ref='O101'; END");
  const om = await opdracht(omgeving(map, KWIJT, B), '--hersleutel');
  assert.match(om.uit, /^ {2}1 waarde\(n\) veranderden tijdens het overzetten en zijn gelaten zoals ze zijn\. Staat de app wel stil\?$/m);
  assert.equal(app.prepare("SELECT data FROM tx_ledger WHERE ref='O101'").get().data, later);
  assert.equal(om.status, 0, om.tekst);
});

test('een bestand dat onder het commando verandert of verdwijnt, blijft zoals de app het achterliet', t => {
  const opslag = require('../server/db/opslag'), echt = opslag.schrijfDuurzaam;
  t.after(() => { opslag.schrijfDuurzaam = echt; });
  const pad = (...n) => path.join(HIER, ...n), zet = (m, n, bytes) => { fs.mkdirSync(pad(m), { recursive: true }); fs.writeFileSync(pad(m, n), bytes, { mode: 0o600 }); };
  const n = i => i + '-1700000000000.png';
  for (const i of [1, 2, 3]) zet('uploads', n(i), onderA.versleutelBestand(Buffer.from('oud ' + i), n(i)));
  const regel = s => onderB.versleutel(s) + '\n';
  zet('journaal', 'huidig.log', onderA.versleutel('regel 1') + '\n');

  const nieuw = onderB.versleutelBestand(Buffer.from('nieuwe scan'), n(1));
  let toe = 0;
  opslag.schrijfDuurzaam = (doel, ...rest) => { // vlak voor het wegschrijven is de app aan zet
    if (doel.endsWith(n(1))) { toe++; fs.writeFileSync(doel, nieuw); }
    if (doel.endsWith(n(2))) { toe++; fs.unlinkSync(doel); }
    if (doel.endsWith('huidig.log')) { toe++; fs.appendFileSync(doel, regel('regel 2')); }
    return echt(doel, ...rest);
  };
  const [scans] = bestanden.map(MAPPEN.find(m => m.map === 'uploads'), { hersleutel: true, meld() {} });
  const [journaal] = bestanden.map(MAPPEN.find(m => m.map === 'journaal'), { hersleutel: true, meld() {} });
  assert.equal(toe, 3);
  assert.deepEqual(fs.readdirSync(pad('uploads')).sort(), [n(1), n(3)], 'een gewiste scan is teruggezet, of er bleef iets liggen');
  assert.deepEqual(fs.readFileSync(pad('uploads', n(1))), nieuw, 'de nieuwe scan is overschreven');
  assert.equal(onderB.zegelstand(fs.readFileSync(pad('uploads', n(3))), n(3)), 'huidig');
  assert.deepEqual([scans.herzegeld, scans.gemist, journaal.herzegeld, journaal.gemist], [1, 2, 0, 1]);
  assert.deepEqual(fs.readFileSync(pad('journaal', 'huidig.log'), 'utf8').trim().split('\n').map(onderB.ontsleutel), ['regel 1', 'regel 2'], 'er is een journaalregel weg');
});

/* In de geheugenopslag gaat het contact van een hulpvraag door de motor, en die schrijft
   een hele generatie. Daar kost een vergeten app dus alles van na het laden. */
test('geheugen: wat de app na het laden schreef wordt niet teruggedraaid, en de vorige generatie blijft tot de nieuwe leest', async t => {
  const g = require('../server/db/geheugen'), laad = g.laadGeheugen, schrijf = g.schrijfGeheugenNu;
  t.after(() => Object.assign(g, { laadGeheugen: laad, schrijfGeheugenNu: schrijf }));
  const app = (sleutel, ring, werk) => {
    const r = spawnSync(process.execPath, ['-e', "const o=require('./server/db'),k=require('./server/kluis');(async()=>{await o.load();const d=o.db.data;" + werk +
      ';o.save();await o.flushBijAfsluiten();process.exit(0)})()'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: omgeving(HIER, sleutel, ring, 'geheugen') });
    assert.equal(r.status, 0, r.stderr);
  };
  const M = MAPPEN.find(m => m.map === 'geheugen'), opties = { hersleutel: true, meld() {} };
  const contact = () => onderB.zegelstand(laad().rtfos.casussen[0].contact);
  const vorige = () => fs.readdirSync(path.join(HIER, 'geheugen')).filter(n => n.endsWith('.bak')).sort();
  app(A, '', "d.rtfos={casussen:[{id:1,contact:k.versleutel('tel')}]};o.save();await o.flushBijAfsluiten();d.rtfos.erbij=1");

  g.laadGeheugen = () => { const d = laad(); app(B, A, "d.erbij='van de app'"); return d; };
  const [, een] = bestanden.map(M, opties);
  assert.deepEqual([een.herzegeld, een.gemist], [0, 1]);
  assert.equal(laad().erbij, 'van de app', 'een schrijfactie van de app is teruggedraaid');
  assert.equal(contact(), 'oud');
  g.laadGeheugen = laad;

  // schrijft de motor niets, dan stopt het commando voordat het de vorige generatie opruimt
  const bak = vorige();
  g.schrijfGeheugenNu = () => 0;
  assert.throws(() => bestanden.map(M, opties), /leest niet terug/);
  assert.deepEqual(vorige(), bak);
  g.schrijfGeheugenNu = schrijf;

  const [tel, twee] = bestanden.map(M, opties);
  assert.deepEqual([tel.onleesbaar, twee.herzegeld, contact()], [0, 1, 'huidig']);
  const [na, genest] = bestanden.map(M, { ...opties, hersleutel: false });
  assert.deepEqual([na.oud, genest.oud], [0, 0], 'er ligt nog een generatie met het contact onder de oude sleutel');
  assert.equal(laad().erbij, 'van de app');
});

test('wat met geen sleutel opengaat blijft byte voor byte liggen en staat in de uitvoer', async t => {
  const map = verseMap(t), env = omgeving(map, B, A), uploads = path.join(map, 'uploads');
  assert.equal((await rit(omgeving(map, A), 'vul')).status, 0);
  const db = new DatabaseSync(path.join(map, 'store.db'));
  const val = key => db.prepare('SELECT val FROM kv WHERE key=?').get(key).val;
  const geknakt = Buffer.from(val('proef3').slice(8), 'base64'); geknakt[geknakt.length - 1] ^= 1;
  const stuk = { kv: 'RTGENC1:' + geknakt.toString('base64'), weg: onderKwijt.versleutel('{"van":"een vergeten sleutel"}') };
  const zet = db.prepare('UPDATE kv SET val=? WHERE key=?');
  zet.run(stuk.kv, 'proef3'); zet.run(stuk.weg, 'proef4');
  // een scan die onder de naam van een ander ligt, en een journaalregel die half op schijf kwam
  const ruil = onderA.versleutelBestand(Buffer.from('scan van 20'), '20-1700000000000.png');
  fs.writeFileSync(path.join(uploads, '21-1700000000000.png'), ruil, { mode: 0o600 });
  const log = path.join(map, 'journaal', 'huidig.log'), halve = onderA.versleutel('{"nr":9}').slice(0, 50);
  fs.appendFileSync(log, halve);

  const om = await opdracht(env, '--hersleutel');
  assert.equal(om.status, 1);
  for (const r of [/ONLEESBAAR {2}store\.db kv {2}proef3$/m, /ONLEESBAAR {2}store\.db kv {2}proef4$/m, /ONLEESBAAR {2}uploads\/ {2}21-1700000000000\.png$/m,
    /ONLEESBAAR {2}journaal\/ {2}huidig\.log regel 5$/m, /LET OP: 4 waarde\(n\) gaan met geen enkele sleutel open\. Ze zijn niet aangeraakt\./,
    /Gooi geen enkele oude sleutel weg voordat dat is uitgezocht/, /mag leeg: van wat opengaat hangt niets hier nog/]) assert.match(om.uit, r);
  assert.deepEqual([som(om, 1), som(om, 2), som(om, 3)], [0, 0, 4], 'de rest hoort wel over te zijn');
  assert.deepEqual([val('proef3'), val('proef4')], [stuk.kv, stuk.weg]);
  db.close();
  assert.deepEqual(fs.readFileSync(path.join(uploads, '21-1700000000000.png')), ruil);
  const regels = fs.readFileSync(log, 'utf8').split('\n');
  assert.equal(regels[4], halve); assert.ok(regels.slice(0, 4).every(r => onderB.zegelstand(r) === 'huidig'));
  assert.ok(!om.tekst.includes(A) && !om.tekst.includes(B), 'de uitvoer draagt een sleutel');

  // met de vergeten sleutel erbij gaat ook die ene waarde nog over
  const alsnog = await opdracht(omgeving(map, B, KWIJT + ',' + A), '--hersleutel');
  assert.match(alsnog.uit, /^ {2}1 waarde\(n\) overgezet\.$/m); assert.match(alsnog.uit, /LET OP: 3 waarde/);
});

/* Het wisplan legt de sha-256 van de opgeslagen bytes vast. Zou het commando zo'n scan
   opnieuw verzegelen, dan herkent de opruimer hem niet meer en blijft hij staan. */
test('een identiteitsbewijs dat op zijn wissing wacht, blijft onaangeraakt en wordt daarna gewoon gewist', async t => {
  const map = verseMap(t), uploads = path.join(map, 'uploads');
  const accounts = async (env, werk) => {
    const r = await kind(env, ['-e', `const fs=require('fs'),path=require('path'),kluis=require('./server/kluis'),a=require('./server/accounts');a.init();
      const up=path.join(process.env.RTG_DATA_DIR,'uploads'),w=require('./server/verificatie-wiswerk')({accounts:a,
        identiteitsmap:require('./server/identiteitsmap').maakIdentiteitsmap(up)}),{S}={S:require('./server/accounts/state')};
      (async()=>{${werk}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(3)})`]).klaar;
    assert.equal(r.status, 0, r.fout);
  };
  await accounts(omgeving(map, A), `fs.mkdirSync(up,{recursive:true});
    for(const i of [1,2,3]){const u=a.createUserSync({email:'lid'+i+'@voorbeeld.test',password:'proefwachtwoord1',realName:'Lid '+i,tier:'rtg'});
      for(const n of ['oud','nu']){const naam=u.id+'-'+n+'.png';fs.writeFileSync(path.join(up,naam),kluis.versleutelBestand(Buffer.from(naam),naam),{mode:0o600});}
      const md={};if(i===1)w.plan(u.id,md,[u.id+'-nu.png']);a.wijzigVerificatie(u.id,{status:'approved',docFilename:u.id+'-nu.png',memberState:md});}
    S.db.prepare("UPDATE users SET member_state='RTGV2:stuk' WHERE id=3").run();`);
  const alle = ['1-nu.png', '1-oud.png', '2-nu.png', '2-oud.png', '3-nu.png', '3-oud.png'];
  assert.deepEqual(fs.readdirSync(uploads).sort(), alle);
  const over = () => fs.readdirSync(uploads).sort().filter(n => onderB.zegelstand(fs.readFileSync(path.join(uploads, n)), n) === 'huidig');

  // zonder de sleutel van de kluis is niet te zien wat er op een wissing wacht: dan blijft alles liggen
  fs.renameSync(path.join(map, 'vault.key'), path.join(map, 'elders'));
  const blind = await opdracht(omgeving(map, B, A), '--hersleutel');
  assert.match(blind.uit, /^ {2}6 identiteitsbestand\(en\) zijn niet aangeraakt/m);
  assert.deepEqual(over(), []); assert.ok(!fs.existsSync(path.join(map, 'vault.key')), 'er is een nieuwe kluissleutel gemaakt');
  fs.renameSync(path.join(map, 'elders'), path.join(map, 'vault.key'));

  const om = await opdracht(omgeving(map, B, A), '--hersleutel');
  assert.match(om.uit, /^ {2}3 identiteitsbestand\(en\) zijn niet aangeraakt: ze wachten op een wissing/m);
  assert.deepEqual(over(), ['1-nu.png', '2-nu.png', '2-oud.png'], 'het plan van lid 1 en het onleesbare dossier van lid 3 gaan voor');
  assert.equal(om.status, 1); assert.match(om.uit, /RTG_ENC_RING MOET BLIJVEN STAAN/);

  // de app wist wat gepland was; daarna gaat de rest over
  await accounts(omgeving(map, B, A), "if(await w.hervat()!==1)throw new Error('de wissing is niet uitgevoerd');S.db.prepare('UPDATE users SET member_state=NULL WHERE id=3').run();");
  assert.deepEqual(fs.readdirSync(uploads).sort(), alle.filter(n => n !== '1-oud.png'));
  const klaar = await opdracht(omgeving(map, B, A), '--hersleutel');
  assert.equal(klaar.status, 0, klaar.tekst); assert.equal(over().length, 5);
});

test('een zegel op een plek die het commando niet kent, houdt de oude sleutel vast', async t => {
  const map = verseMap(t), env = omgeving(map, B, A), pad = (...n) => path.join(map, ...n);
  assert.equal((await rit(omgeving(map, A), 'vul')).status, 0);
  assert.equal((await opdracht(env, '--hersleutel')).status, 0);

  const sql = (naam, zinnen, ...p) => { const d = new DatabaseSync(pad(naam)); try { d.exec(zinnen); if (p.length) d.prepare(p[0]).run(...p.slice(1)); } finally { d.close(); } };
  const bestand = (naam, bytes) => { fs.mkdirSync(path.dirname(pad(naam)), { recursive: true }); fs.writeFileSync(pad(naam), bytes); };
  const geheim = onderA.versleutel('onder de oude sleutel'), plekken = [];
  const plant = (plek, doe) => { plekken.push(plek); doe(); };
  plant('storingen.db ontvangsten.notitie', () => sql('storingen.db', 'ALTER TABLE ontvangsten ADD COLUMN notitie TEXT', "UPDATE ontvangsten SET notitie=? WHERE id='melding-1'", geheim));
  plant('rtg.db los.veld', () => sql('rtg.db', 'CREATE TABLE los (veld TEXT)', 'INSERT INTO los VALUES (?)', geheim));
  plant('store.db kv proef7 (binnenin)', () => sql('store.db', '', "UPDATE kv SET val=? WHERE key='proef7'", onderB.versleutel(JSON.stringify({ diep: JSON.stringify({ geheim }) }))));
  plant('store.db kv proef6 (binnenin)', () => sql('store.db', '', "UPDATE kv SET val=? WHERE key='proef6'", onderB.versleutel(JSON.stringify({ gebonden: onderA.versleutelBestand(Buffer.from('x'.repeat(40)), 'context').toString('base64') }))));
  plant('los.bin', () => bestand('los.bin', onderA.versleutelBuf(Buffer.from('x'))));
  plant('nieuw/briefje.txt', () => bestand('nieuw/briefje.txt', geheim));
  plant('media/vreemd.png', () => bestand('media/vreemd.png', onderA.versleutelBestand(Buffer.from('x'), 'vreemd.png')));
  plant('vloot/groep/store.db kv', () => { fs.mkdirSync(pad('vloot/groep'), { recursive: true }); sql('vloot/groep/store.db', 'CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT)', 'INSERT INTO kv VALUES (?,?)', 'x', geheim); });
  // dit hoort er niet bij: onder de huidige sleutel, of iets wat een lid zelf heeft getikt
  bestand('los-huidig.bin', onderB.versleutelBuf(Buffer.from('x')));
  bestand('nieuw/logboek.log', onderB.versleutel('een') + '\n' + onderB.versleutel('twee') + '\n');
  sql('store.db', '', "UPDATE kv SET val=? WHERE key='proef8'", onderB.versleutel(JSON.stringify({ tekst: 'RTGENC1:' + 'A'.repeat(60) })));

  for (const args of [[], ['--hersleutel']]) {
    const r = await opdracht(env, ...args);
    assert.equal(r.status, 1, r.tekst);
    const regel = /MOET BLIJVEN STAAN:\n {2}- Verzegeld op een plek die dit commando niet kent: (.*)\. Zoek eerst uit/.exec(r.uit);
    assert.ok(regel, r.tekst);
    assert.deepEqual(regel[1].split(', ').sort(), [...plekken].sort());
  }
  for (const n of ['los.bin', 'nieuw', 'media/vreemd.png', 'vloot']) fs.rmSync(pad(n), { recursive: true });
  sql('storingen.db', 'UPDATE ontvangsten SET notitie=NULL'); sql('rtg.db', 'DROP TABLE los'); sql('store.db', "DELETE FROM kv WHERE key IN ('proef6','proef7')");
  assert.equal((await opdracht(env)).status, 0);
});

test('bewijsarchieven worden geteld en niet aangeraakt', async t => {
  const map = verseMap(t), los = fs.realpathSync(verseMap(t)), ex = verseMap(t);
  const { hash } = require('../server/kern/bewijsvlak/canon'), archief = require('../server/kern/bewijsvlak/legacy-archive');
  const entries = [{ id: 'oud-1', wat: 'een besluit' }];
  const plan = { needed: true, migrationId: 'm1', planId: 'p1', legacySetDigest: hash(entries) };
  plan.archive = { format: archief.FORMAT, migrationId: 'm1', planId: 'p1', legacySetDigest: plan.legacySetDigest, count: 1, entries };
  const r = archief.archiveer({ plan, kluis: onderA, directory: los, dataDirectory: map });
  fs.writeFileSync(path.join(ex, 'uitvoer.rtge'), onderA.versleutelBestand(Buffer.from('{}'), 'uitvoer.rtge'));
  const env = { ...omgeving(map, B, A), RTG_EVIDENCE_ARCHIVE_DIR: los, RTG_EVIDENCE_EXPORT_DIR: ex }, voor = [afdruk(los), afdruk(ex)];

  const om = await opdracht(env, '--hersleutel');
  assert.equal(om.status, 1, 'de sleutel van het bewijs is vrijgegeven: ' + om.tekst);
  assert.match(om.uit, /- 2 bewijsarchief\(en\) onder een oude sleutel\. Die blijven zo/);
  assert.deepEqual([afdruk(los), afdruk(ex)], voor);
  // en dat is waarom: het ontvangstbewijs rust op deze bytes, en met A in de ring klopt het nog
  const receipt = { migrationId: 'm1', planId: 'p1', archiveId: r.archiveId, archiveFile: r.fileName, legacySetDigest: r.legacySetDigest,
    migratedCount: 1, archivePayloadDigest: r.payloadDigest, archiveCipherDigest: r.cipherDigest };
  assert.equal(archief.verifieerReceipt({ receipt, kluis: onderB, directory: los, dataDirectory: map }).verified, true);
  // staan de mappen niet in de omgeving, dan zegt het commando dat het ze niet heeft geteld
  assert.match((await opdracht(omgeving(map, B, A))).uit, /Niet geteld: bewijsarchieven/);
});

test('media in de objectopslag gaat mee', async t => {
  const map = verseMap(t), nep = await require('./lib/nep-s3')(t, new Map()), { objecten } = nep;
  const hex = c => c.repeat(32), oud = [hex('a') + '.png', 'prive-' + hex('b') + '.mp4', hex('c') + '.jpg'];
  for (const n of oud) objecten.set('media/' + n, onderA.versleutelBestand(Buffer.from('beeld ' + n), n));
  objecten.set('media/' + hex('d') + '.png', Buffer.from('van voor de sleutel'));
  const env = { ...omgeving(map, B, A), ...nep.env };

  const om = await opdracht(env, '--hersleutel');
  assert.equal(om.status, 0, om.tekst);
  assert.deepEqual(om.plek, { 'media in de objectopslag': [4, 0, 0, 0] });
  for (const n of oud) assert.equal(String(onderB.ontsleutelBestand(objecten.get('media/' + n), n)), 'beeld ' + n);
  assert.ok([...objecten].every(([n, b]) => onderB.zegelstand(b, n.slice(6)) === 'huidig'));

  // wat niet opengaat blijft liggen; wat er niet hoort, telt als onbekend
  const stuk = onderKwijt.versleutelBestand(Buffer.from('x'), oud[0]);
  objecten.set('media/' + oud[0], stuk); objecten.set('media/map/vreemd.png', Buffer.from('x'));
  const weer = await opdracht(env, '--hersleutel');
  assert.equal(weer.status, 1);
  assert.match(weer.uit, new RegExp('ONLEESBAAR {2}media in de objectopslag {2}' + oud[0])); assert.match(weer.uit, /niet kent: objectopslag map\/vreemd\.png\./);
  assert.ok(objecten.get('media/' + oud[0]).equals(stuk));

  // wist de app een object nadat het gelezen is, dan komt het niet terug
  const backend = require('../server/media/s3').maakS3Backend(nep.cfg), weg = hex('e') + '.png', get = backend.get;
  objecten.clear(); objecten.set('media/' + weg, onderA.versleutelBestand(Buffer.from('x'), weg));
  backend.get = async n => { const b = await get(n); objecten.delete('media/' + n); return b; };
  const { tellingen: [tel] } = await bestanden.objecten(backend, { hersleutel: true, meld() {} });
  assert.deepEqual([tel.herzegeld, tel.gemist, objecten.size], [0, 1, 0]);
});

test('zonder goede sleutels, optie of eigenaar gebeurt er niets', async t => {
  const map = verseMap(t);
  assert.equal((await rit(omgeving(map, A), 'vul')).status, 0);
  const voor = afdruk(map), weigert = async (env, reden, ...args) => {
    const r = await opdracht(env, ...args);
    assert.equal(r.status, 64, r.tekst); assert.match(r.fout, reden);
    assert.ok(!/ at .*:\d+:\d+/.test(r.fout), 'een melding voor een beheerder is geen stapel regelnummers');
    assert.deepEqual(afdruk(map), voor);
  };
  await weigert(omgeving(map, B, A), /Onbekende optie: --hersleutelen/, '--hersleutelen');
  await weigert(omgeving(map, ''), /RTG_ENC_KEY staat niet in deze omgeving/, '--hersleutel');
  await weigert(omgeving(map, B, A + ',,x'), /RTG_ENC_RING: plek 2 is leeg/, '--hersleutel');
  await weigert(omgeving(map, '', A), /RTG_ENC_RING is gezet en RTG_ENC_KEY niet/);

  // Als root over de datamap van de app zou zij haar eigen bestanden niet meer kunnen lezen.
  const root = process.getuid() === 0;
  if (root) fs.chownSync(map, 1000, 1000);
  await weigert({ ...omgeving(map, B, A), RTG_DATA_DIR: root ? map : '/usr' }, /is van gebruiker \d+ en dit draait als \d+/, '--hersleutel');
  if (root) fs.chownSync(map, 0, 0);

  // in de container komen de sleutels uit een gemount bestand
  const geheimen = path.join(verseMap(t), 'rtg_env');
  fs.writeFileSync(geheimen, 'RTG_ENC_KEY=' + B + '\nRTG_ENC_RING="' + A + '"\n', { mode: 0o600 });
  const uitBestand = await opdracht({ ...omgeving(map, ''), RTG_ENV_FILE: geheimen });
  assert.equal(som(uitBestand, 3), 0, uitBestand.tekst); assert.ok(som(uitBestand, 1) > 0);

  // iets met de naam van een database dat er geen is, stopt de ronde met de naam erbij
  fs.writeFileSync(path.join(map, 'a.db'), 'dit is geen database, maar wel een bestand met deze naam');
  const stop = await opdracht(omgeving(map, B, A));
  assert.equal(stop.status, 1); assert.match(stop.fout, /GESTOPT: a\.db: /);
});
