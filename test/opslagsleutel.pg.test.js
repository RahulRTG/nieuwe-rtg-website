/* DE OPSLAGSLEUTEL VERVANGEN OP EEN ECHTE POSTGRESQL.

   Dezelfde vraag als in test/opslagsleutel-start.test.js, op de opslag van
   productie. Twee dingen zijn hier anders. De start stopt niet maar blijft
   proberen, dus "geweigerd" betekent hier: er komt geen verkeer door en de reden
   staat er elke keer bij. En een LEGE database wordt gevuld met wat er lokaal
   ligt: mist db.json alleen zijn sleutel, dan mag daar niets in komen.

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
  for (const t of ['kv', 'tx_ledger', 'economische_boekingen', 'leden_gids', 'users']) await pool.query('DROP TABLE IF EXISTS ' + t + ' CASCADE');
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
