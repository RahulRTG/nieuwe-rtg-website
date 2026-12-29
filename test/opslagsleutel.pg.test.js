/* DE OPSLAGSLEUTEL VERVANGEN OP EEN ECHTE POSTGRESQL.

   Dezelfde vraag als in test/opslagsleutel-start.test.js, op de opslag van
   productie. Twee dingen zijn hier anders. De start stopt niet maar blijft
   proberen, dus "geweigerd" betekent hier: er komt geen verkeer door en de reden
   staat er elke keer bij. En een LEGE database wordt gevuld met wat er lokaal
   ligt: mist db.json alleen zijn sleutel, dan mag daar niets in komen.

   Daarna het hersleutelen (scripts/opslagsleutel.js), met dezelfde eisen als op
   SQLite in test/opslagsleutel.test.js. MUTATIES die hier een toets laten zakken: de
   oude waarde uit de UPDATE, geen transactie om een brok, geen nieuw versienummer of
   geen bericht aan andere servers, het wisplan alleen lokaal zoeken, vreemde kolommen
   overslaan.

   Draait alleen met DATABASE_URL en vraagt een database voor zichzelf: npm run
   test:pg. */
'use strict';
const { test } = require('node:test');
const { verplicht } = require('./infra');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { kluisMet, kind, rit, opdracht, som, wachtOp, wedloop } = require('./lib/opslagsleutel-proef');

const URL = process.env.DATABASE_URL || process.env.PG_URL;
verplicht('pg', !!URL, 'DATABASE_URL ontbreekt; deze proef vereist een echte PostgreSQL');

const WORTEL = path.join(__dirname, '..');
const A = 'opslagsleutel A die als wachtzin al jaren meegaat';
const B = crypto.randomBytes(32).toString('hex');
const GEMIST = /ontbrekende oude sleutel in RTG_ENC_RING/;
const { Pool } = require('../server/pgwire');
const pool = new Pool({ connectionString: URL, max: 2 });
test.after(() => pool.end());

const verseMap = t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opslagsleutel-pg-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  return map;
};
const omgeving = (map, sleutel, ring) => ({ RTG_DATA_DIR: map, RTG_STORE: 'postgres', DATABASE_URL: URL, PG_URL: '',
  REDIS_URL: '', RTG_ENC_KEY: sleutel, RTG_ENC_RING: ring || '' });

/* Een kind per stand; `werk` krijgt de opslag nadat PostgreSQL gestart is. */
function draai(env, werk) {
  const code = "const o=require('./server/db');(async()=>{await o.load();if(o.STORE==='postgres')await o.startPostgres();" +
    'const uit=await (' + werk + ')(o,o.db.data);await o.flushBijAfsluiten();' +
    "console.log(JSON.stringify(uit??null));process.exit(0)})()" +
    ".catch(e=>{console.error('START GEWEIGERD: '+e.message);process.exit(3)})";
  const r = spawnSync(process.execPath, ['-e', code], { cwd: WORTEL, encoding: 'utf8', env: { ...process.env, ...env } });
  return { status: r.status, fout: r.stderr, uit: r.status === 0 ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
}
async function leeg() {
  for (const t of ['kv', 'tx_ledger', 'economische_boekingen', 'leden_gids', 'users', 'los']) await pool.query('DROP TABLE IF EXISTS ' + t + ' CASCADE');
  await pool.query('DROP SEQUENCE IF EXISTS kv_ver_seq');
}
const kvRijen = async () => (await pool.query("SELECT to_regclass('kv') AS t")).rows[0].t
  ? (await pool.query('SELECT key, val, ver FROM kv ORDER BY key')).rows : [];

test('met de ring gaat alles door, zonder de ring draagt de instance geen verkeer', async t => {
  await leeg();
  const map = verseMap(t);
  const een = draai(omgeving(map, A), "(o,d)=>{d.proef={van:'sleutel A'};o.save()}");
  assert.equal(een.status, 0, een.fout);

  const voor = await kvRijen();
  assert.ok(voor.some(r => r.key === 'proef' && r.val.startsWith('RTGENC1:')), 'de proefrij ligt verzegeld in kv');
  const zonder = draai(omgeving(map, B), '(o,d)=>d.proef');
  assert.equal(zonder.status, 3, 'er is gestart zonder de sleutel van de gegevens: ' + JSON.stringify(zonder));
  assert.match(zonder.fout, GEMIST);
  assert.deepEqual(await kvRijen(), voor, 'een geweigerde start heeft de database veranderd');

  const met = draai(omgeving(map, B, A), "(o,d)=>{const oud=d.proef;d.erbij={van:'sleutel B'};o.save();return oud}");
  assert.equal(met.status, 0, met.fout);
  assert.deepEqual(met.uit, { van: 'sleutel A' });
  const weer = draai(omgeving(map, B, A), '(o,d)=>({proef:d.proef,erbij:d.erbij})');
  assert.deepEqual(weer.uit, { proef: { van: 'sleutel A' }, erbij: { van: 'sleutel B' } });
  assert.equal(draai(omgeving(map, A), '(o,d)=>d.erbij').status, 3, 'er is na de wissel nog onder de oude sleutel geschreven');
});

test('een lege database wordt niet gevuld als db.json alleen zijn sleutel mist', async t => {
  await leeg();
  const map = verseMap(t);
  // een installatie die nog op db.json draaide, onder sleutel A
  const json = draai({ ...omgeving(map, A), RTG_STORE: 'json', DATABASE_URL: '' }, "(o,d)=>{d.proef={van:'sleutel A'};o.save()}");
  assert.equal(json.status, 0, json.fout);

  const zonder = draai(omgeving(map, B), '(o,d)=>d.proef');
  assert.equal(zonder.status, 3, 'de lege database is met andere gegevens gevuld: ' + JSON.stringify(zonder));
  assert.match(zonder.fout, GEMIST);
  assert.deepEqual(await kvRijen(), [], 'er staat al iets in kv');

  const met = draai(omgeving(map, B, A), '(o,d)=>d.proef');
  assert.equal(met.status, 0, met.fout);
  assert.deepEqual(met.uit, { van: 'sleutel A' }, 'met de oude sleutel erbij neemt de database alles over');
});

/* ---------- het hersleutelen ---------- */

// De omgeving van een kind dat niet aan die van dit proces hangt.
const onder = (map, sleutel, ring) => ({ ...process.env, ...omgeving(map, sleutel, ring), NODE_NO_WARNINGS: '1' });

test('het commando zet alles in PostgreSQL en ernaast over, en daarna mag A weg', async t => {
  await leeg();
  const map = verseMap(t), vol = await rit(onder(map, A), 'vul');
  assert.equal(vol.status, 0, vol.fout);
  const stand = await opdracht(onder(map, B, A));
  assert.equal(stand.status, 1); assert.match(stand.uit, /RTG_ENC_RING MOET BLIJVEN STAAN/);
  for (const plek of ['postgres kv', 'postgres kv: contact in hulpvragen', 'postgres kv: Steun-historie', 'postgres economische_boekingen', 'postgres tx_ledger', 'db.json', 'media/'])
    assert.ok(stand.plek[plek] && stand.plek[plek][1] > 0, plek + ' is niet geteld: ' + stand.tekst);
  assert.deepEqual([som(stand, 0), som(stand, 3)], [0, 0], stand.tekst);

  const om = await opdracht(onder(map, B, A), '--hersleutel');
  assert.equal(om.status, 0, om.tekst); assert.match(om.uit, /RTG_ENC_RING mag leeg/);
  assert.deepEqual([som(om, 1), som(om, 2), som(om, 3)], [0, 0, 0]);
  const na = await rit(onder(map, B), 'lees');
  assert.equal(na.status, 0, na.fout);
  assert.deepEqual(na.inhoud, vol.inhoud, 'zonder A leest de app niet meer alles');
  const weer = await opdracht(onder(map, B, A), '--hersleutel');
  assert.match(weer.uit, /^ {2}0 waarde\(n\) overgezet\.$/m);

  // een kolom die het commando niet kent houdt de ring vast
  await pool.query('CREATE TABLE los (veld text)');
  await pool.query('INSERT INTO los VALUES ($1)', [kluisMet(A).versleutel('x')]);
  const vreemd = await opdracht(onder(map, B, A));
  assert.equal(vreemd.status, 1); assert.match(vreemd.uit, /niet kent: postgres los\.veld\./);
});

test('hard afgebroken midden in een transactie, en daarna afgemaakt', async t => {
  await leeg();
  const map = verseMap(t), vol = await rit(onder(map, A), 'vul'), huidig = kluisMet(B, A);
  assert.equal(vol.status, 0, vol.fout);
  // op rij proef5 wacht de UPDATE op een slot van deze toets, en daar valt de SIGKILL
  const slot = await pool.connect(), wachters = async () => (await slot.query("SELECT pid FROM pg_stat_activity WHERE datname=current_database() AND wait_event='advisory'")).rows;
  t.after(async () => { slot.release(); await pool.query('DROP FUNCTION IF EXISTS wacht() CASCADE'); });
  await slot.query('SELECT pg_advisory_lock(7301)');
  await slot.query('CREATE FUNCTION wacht() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_advisory_xact_lock(7301); RETURN NEW; END $$');
  await slot.query("CREATE TRIGGER wacht BEFORE UPDATE ON kv FOR EACH ROW WHEN (NEW.key='proef5') EXECUTE FUNCTION wacht()");
  const p = kind(onder(map, B, A), ['scripts/opslagsleutel.js', '--hersleutel']);
  await wachtOp(async () => (await wachters()).length === 1);
  const [{ pid }] = await wachters();
  p.kill('SIGKILL');
  assert.equal((await p.klaar).signaal, 'SIGKILL');
  await slot.query('SELECT pg_advisory_unlock(7301)');
  await wachtOp(async () => !(await slot.query('SELECT 1 FROM pg_stat_activity WHERE pid=$1', [pid])).rows.length);

  const rij = Object.fromEntries((await kvRijen()).map(r => [r.key, huidig.zegelstand(r.val)]));
  assert.deepEqual([rij.proef4, rij.proef5, rij.proef6], ['huidig', 'oud', 'oud'], 'de afgebroken transactie is niet teruggedraaid');
  await pool.query('DROP TRIGGER wacht ON kv');
  assert.deepEqual((await rit(onder(map, B, A), 'lees')).inhoud, vol.inhoud, 'halverwege leest de app niet alles');
  const om = await opdracht(onder(map, B, A), '--hersleutel');
  assert.equal(om.status, 0, om.tekst);
  assert.deepEqual((await rit(onder(map, B), 'lees')).inhoud, vol.inhoud);
});

test('wat een app intussen in de database schrijft, blijft staan', async t => {
  await leeg();
  // de echte tabellen, gemaakt door de app zelf
  assert.equal(draai(omgeving(verseMap(t), B), '()=>1').status, 0);
  await pool.query('DELETE FROM kv'); await pool.query('DELETE FROM tx_ledger');
  const onderA = kluisMet(A), onderB = kluisMet(B, A), kant = require('../scripts/lib/opslagsleutel-rijen').pgKant(URL);
  const luister = await pool.connect(), gehoord = [];
  luister.on('notification', m => gehoord.push(m.payload));
  try {
    await luister.query('LISTEN ' + require('../server/pg/schrijflanen').KANAAL);
    await wedloop({ kant, onderA, onderB, app: async (sql, p) => (await pool.query(sql, p)).rows });
    await wachtOp(() => gehoord.length);
    assert.deepEqual(gehoord, ['rtfos'], 'alleen de collectie met andere inhoud wordt omgeroepen');
  } finally { luister.release(); await kant.sluit(); }
});

test('het wisplan van een identiteitsbewijs wordt uit PostgreSQL gelezen', async t => {
  await leeg();
  const map = verseMap(t), uploads = path.join(map, 'uploads'), onderA = kluisMet(A), onderB = kluisMet(B, A);
  const kluissleutel = crypto.randomBytes(32), S = require('../server/accounts/state');
  Object.assign(S, { VAULT: kluissleutel, RING: null });
  await pool.query('CREATE TABLE users (id bigint PRIMARY KEY, member_state text)');
  const md = JSON.stringify({ verificatieWiswerk: { id: 'w1', bestanden: [{ naam: '41-oud.png', hash: 'x' }] } });
  await pool.query('INSERT INTO users VALUES ($1,$2)', [41, require('../server/accounts/gebonden').zegel('member_state', 41, md)]);
  fs.mkdirSync(uploads);
  for (const n of ['41-oud.png', '41-nu.png', '42-nu.png']) fs.writeFileSync(path.join(uploads, n), onderA.versleutelBestand(Buffer.from(n), n));
  const om = await opdracht({ ...onder(map, B, A), RTG_VAULT_KEY: kluissleutel.toString('hex') }, '--hersleutel');
  assert.match(om.uit, /^ {2}1 identiteitsbestand\(en\) zijn niet aangeraakt/m);
  assert.deepEqual(['41-oud.png', '41-nu.png', '42-nu.png'].map(n => onderB.zegelstand(fs.readFileSync(path.join(uploads, n)), n)), ['oud', 'huidig', 'huidig']);
});
