/* STARTEN MET EEN NIEUWE OPSLAGSLEUTEL, op echte opslag en in echte processen.

   Wat hier op het spel staat: na een nieuwe RTG_ENC_KEY moet alles van de oude
   sleutel leesbaar blijven (RTG_ENC_RING), en zonder die oude sleutel moet de
   start stoppen in plaats van iets nieuws over de echte gegevens te zaaien. Dat
   laatste deed de geheugenopslag, en de overstap van db.json naar een andere
   opslag deed het ook: allebei met een regel in het log als enige spoor.

   De module zelf staat in test/kluis-ring.test.js, PostgreSQL in
   test/opslagsleutel.pg.test.js.

   MUTATIES die zijn gedraaid (LAT.md regel 2): `streng` weghalen uit
   leesLokaleSnapshot laat beide overstaptoetsen zakken; laadGeheugen weer null
   laten teruggeven, of laten terugrollen voorbij een ontbrekende sleutel, laat de
   geheugentoets zakken.

   Draai los: node --test test/opslagsleutel-start.test.js */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { startServer, stopNet } = require('./helper');

const WORTEL = path.join(__dirname, '..');
const A = 'opslagsleutel A die als wachtzin al jaren meegaat';
const B = crypto.randomBytes(32).toString('hex');
const GEMIST = /ontbrekende oude sleutel in RTG_ENC_RING/;

const verseMap = t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opslagsleutel-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
};
const omgeving = (map, store, sleutel, ring) => ({ RTG_DATA_DIR: map, RTG_STORE: store, RTG_ENC_KEY: sleutel,
  RTG_ENC_RING: ring || '', DATABASE_URL: '', PG_URL: '', REDIS_URL: '' });

/* Een kind per stand: db.js en kluis.js lezen hun omgeving bij het laden. `werk`
   krijgt de geladen opslag en geeft terug wat de toets wil zien. */
function draai(env, werk) {
  const code = "const o=require('./server/db');(async()=>{await o.load();const uit=await (" + werk + ")(o,o.db.data);" +
    "await o.flushBijAfsluiten();console.log(JSON.stringify(uit??null));process.exit(0)})()" +
    ".catch(e=>{console.error('START GEWEIGERD: '+e.message);process.exit(3)})";
  const r = spawnSync(process.execPath, ['-e', code], { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, ...env } });
  return { status: r.status, fout: r.stderr, uit: r.status === 0 ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
}
// Alle bytes in de map, zonder de hulpbestanden die SQLite bij het openen aanraakt.
function afdruk(map) {
  const h = crypto.createHash('sha256');
  (function loop(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name < y.name ? -1 : 1)) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) loop(p);
      else if (!/-(wal|shm)$/.test(e.name)) h.update(p + '\0').update(fs.readFileSync(p));
    }
  })(map);
  return h.digest('hex');
}

for (const store of ['json', 'sqlite', 'geheugen']) {
  test(store + ': met de ring gaat alles door, zonder de ring stopt de start', t => {
    const map = verseMap(t);
    const een = draai(omgeving(map, store, A), "(o,d)=>{d.proef={van:'sleutel A'};o.save()}");
    assert.equal(een.status, 0, een.fout);

    // zonder de oude sleutel: weigeren met de oorzaak, en van de gegevens afblijven
    const voor = afdruk(map);
    const zonder = draai(omgeving(map, store, B), '(o,d)=>d.proef');
    assert.equal(zonder.status, 3, 'er is gestart zonder de sleutel van de gegevens: ' + JSON.stringify(zonder));
    assert.match(zonder.fout, GEMIST);
    assert.ok(!zonder.fout.includes(A) && !zonder.fout.includes(B), 'de melding draagt een sleutel');
    assert.equal(afdruk(map), voor, 'een geweigerde start heeft gegevens veranderd');

    // met de ring: het oude leesbaar, het nieuwe onder B
    const met = draai(omgeving(map, store, B, A), "(o,d)=>{const oud=d.proef;d.erbij={van:'sleutel B'};o.save();return oud}");
    assert.equal(met.status, 0, met.fout);
    assert.deepEqual(met.uit, { van: 'sleutel A' });
    const weer = draai(omgeving(map, store, B, A), '(o,d)=>({proef:d.proef,erbij:d.erbij})');
    assert.deepEqual(weer.uit, { proef: { van: 'sleutel A' }, erbij: { van: 'sleutel B' } });

    // terug met alleen A: wat na de wissel geschreven is, ligt niet meer onder A, en
    // een oudere generatie die nog wel opengaat is geen reden om het te vergeten
    const terug = draai(omgeving(map, store, A), '(o,d)=>d.erbij');
    assert.equal(terug.status, 3, 'er is na de wissel nog onder de oude sleutel geschreven');
  });
}

/* DE OVERSTAP. db.json is dan de enige bron, en wat de lader teruggeeft wordt
   meteen als de nieuwe opslag weggeschreven. */
for (const naar of ['geheugen']) {
  test('de overstap van db.json naar ' + naar + ' zaait niet over gegevens die alleen hun sleutel missen', t => {
    const map = verseMap(t);
    assert.equal(draai(omgeving(map, 'json', A), "(o,d)=>{d.proef={van:'sleutel A'};o.save()}").status, 0);

    const zonder = draai(omgeving(map, naar, B), '(o,d)=>d.proef');
    assert.equal(zonder.status, 3, 'de nieuwe opslag is met andere gegevens gevuld: ' + JSON.stringify(zonder));
    assert.match(zonder.fout, GEMIST);

    // dezelfde map, nu met de oude sleutel erbij: de overstap neemt alles mee
    const met = draai(omgeving(map, naar, B, A), '(o,d)=>d.proef');
    assert.equal(met.status, 0, met.fout);
    assert.deepEqual(met.uit, { van: 'sleutel A' });
  });
}

/* Naar sqlite gaat de overstap alleen op verzoek: een datamap zonder store.db kan
   ook een verloren opslag zijn (server/db/sqlite-bron.js). */
test('van db.json naar sqlite: de start weigert, en store:uit-json zet hem om zonder iets te vervangen', t => {
  const map = verseMap(t), store = path.join(map, 'store.db');
  const om = env => spawnSync(process.execPath, ['scripts/store-uit-json.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env });
  assert.equal(draai(omgeving(map, 'json', A), "(o,d)=>{d.proef={van:'sleutel A'};o.save()}").status, 0);
  const voor = afdruk(map);
  assert.match(draai(omgeving(map, 'sqlite', A), '(o,d)=>d.proef').fout, /Store ontbreekt naast bestaande opslaginhoud/);
  const zonder = om(omgeving(map, 'sqlite', B));
  assert.equal(zonder.status, 1); assert.match(zonder.stderr, GEMIST);
  assert.equal(afdruk(map), voor, 'een weigering heeft iets achtergelaten');

  const goed = om(omgeving(map, 'sqlite', B, A));
  assert.equal(goed.status, 0, goed.stderr);
  assert.deepEqual(fs.readdirSync(map).filter(n => n.startsWith('.store')), []);
  assert.deepEqual(draai(omgeving(map, 'sqlite', B), '(o,d)=>d.proef').uit, { van: 'sleutel A' });
  const na = fs.readFileSync(store), weer = om(omgeving(map, 'sqlite', B, A));
  assert.equal(weer.status, 64); assert.match(weer.stderr, /Er ligt al een store\.db/);
  assert.deepEqual(fs.readFileSync(store), na, 'een bestaande opslag is vervangen');
});

test('geheugen: een beschadigde nieuwste generatie rolt nog steeds terug', t => {
  const map = verseMap(t), manifest = path.join(map, 'geheugen', 'manifest.rtgm');
  assert.equal(draai(omgeving(map, 'geheugen', A), "(o,d)=>{d.proef={n:1};o.save()}").status, 0);
  assert.equal(draai(omgeving(map, 'geheugen', A), "(o,d)=>{d.proef={n:2};o.save()}").status, 0);
  const heel = fs.readFileSync(manifest), stuk = Buffer.from(heel);
  stuk[stuk.length - 1] ^= 1;
  fs.writeFileSync(manifest, stuk);
  const terug = draai(omgeving(map, 'geheugen', A), '(o,d)=>d.proef');
  assert.equal(terug.status, 0, terug.fout);
  assert.ok(terug.uit && terug.uit.n >= 1, 'teruggerold naar de vorige generatie: ' + JSON.stringify(terug.uit));
});

test('geheugen: van de eigen geheugen.key naar RTG_ENC_KEY, met die regel in de ring', t => {
  const map = verseMap(t);
  assert.equal(draai(omgeving(map, 'geheugen', ''), "(o,d)=>{d.proef={van:'geheugen.key'};o.save()}").status, 0);
  const zonder = draai(omgeving(map, 'geheugen', B), '(o,d)=>d.proef');
  assert.equal(zonder.status, 3, 'met een nieuwe RTG_ENC_KEY is er over de eigen sleutel heen gestart');
  assert.match(zonder.fout, /geheugen\.key/);
  const regel = fs.readFileSync(path.join(map, 'geheugen.key'), 'utf8').trim();
  const met = draai(omgeving(map, 'geheugen', B, regel), '(o,d)=>d.proef');
  assert.equal(met.status, 0, met.fout);
  assert.deepEqual(met.uit, { van: 'geheugen.key' });
});

/* EN DE HELE SERVER: wat hierboven per opslag geldt, geldt ook voor de start die
   een beheerder doet, met accounts, uploads en alle andere lezers erbij. */
test('de server: met de ring op, zonder de ring niet', async t => {
  const map = verseMap(t);
  const eerste = await startServer({ env: omgeving(map, 'sqlite', A) });
  await stopNet(eerste.child);

  const tweede = await startServer({ env: omgeving(map, 'sqlite', B, A) });
  const klaar = await fetch(tweede.base + '/api/ready');
  assert.equal(klaar.status, 200, 'met de ring draagt hij verkeer');
  await stopNet(tweede.child);

  const derde = spawn(process.execPath, [path.join(WORTEL, 'server', 'server.js')], {
    env: { ...process.env, NODE_ENV: 'test', RTG_BIND: '127.0.0.1', PORT: '0', ...omgeving(map, 'sqlite', B) },
    stdio: ['ignore', 'pipe', 'pipe'] });
  let tekst = '';
  derde.stdout.on('data', d => { tekst += d; }); derde.stderr.on('data', d => { tekst += d; });
  const code = await new Promise(klaar2 => {
    const grens = setTimeout(() => derde.kill('SIGKILL'), 60000);
    derde.on('exit', c => { clearTimeout(grens); klaar2(c); });
  });
  assert.ok(code > 0, 'de server is zonder de oude sleutel gestart (exit ' + code + ')');
  assert.match(tekst, GEMIST);
});
