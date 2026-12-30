'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const maak = require('../server/kern/reisbureau-aanvraag');
const crypto = require('node:crypto');
const sess = { key: 'a', tier: 'lifestyle' }, invoer = { tripId: 'reis', reisboekId: '0123abcd', personen: 3 };
const data = () => ({ partnerTrips: [{ id: 'reis', title: 'Reis', dest: 'Rome', netto: 500 }], reisAanvragen: [],
  lifestyle: { a: { reizen: [{ id: '0123abcd', naam: 'Privé', documenten: [{ houder: 'Geheim' }], notitie: 'Privé' }] } } });
function fixture() {
  let bron = data();
  const boek = maak({ crypto, nu: () => '2026-12-29', bewerkCollectie: (contract, fn) => {
    const kopie = structuredClone(bron), uit = fn(kopie); bron = kopie; return uit;
  } });
  return { boek, bron: () => bron };
}
test('eigen voorbereiding, actueel aanbod en minimale bronverwijzing', async () => {
  const f = fixture();
  assert.equal((await f.boek({ ...sess, tier: 'rtg' }, 'A', invoer)).status, 403);
  assert.equal((await f.boek({ ...sess, key: 'b' }, 'B', invoer)).status, 404);
  assert.equal((await f.boek(sess, 'A', { ...invoer, reisboekId: 'x' })).status, 400);
  assert.equal((await f.boek(sess, 'A', { ...invoer, tripId: 'weg' })).status, 404);
  assert.equal(f.bron().reisAanvragen.length, 0);
  const r = await f.boek(sess, 'A', invoer);
  assert.equal(r.entry.status, 'aangevraagd');
  assert.deepEqual(r.entry.voorbereiding, { soort: 'reisboek', id: '0123abcd' });
  assert.doesNotMatch(JSON.stringify(r.entry), /Geheim|Privé/);
  assert.equal((await f.boek(sess, 'A', invoer)).status, 409);
  assert.equal(f.bron().reisAanvragen.length, 1);
});
test('verwijderde bron wordt onder de grendel opnieuw gecontroleerd', async () => {
  const f = fixture(); f.bron().lifestyle.a.reizen = [];
  assert.equal((await f.boek(sess, 'A', invoer)).status, 404);
  assert.equal(f.bron().reisAanvragen.length, 0);
});
test('echte JSON-commit: schrijfverlies geeft geen ontvangst; SIGKILL behoudt bronkoppeling', t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-aanvraag-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const pre = "const assert=require('node:assert/strict'),d=require('./server/db');d.load();";
  function run(code, verraad = '') { return spawnSync(process.execPath, ['-e', pre + code], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, RTG_STORE: 'json', RTG_DATA_DIR: map,
      RTG_SAVE_MS: '3600000', DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', NODE_ENV: 'test', RTG_VERRAAD: verraad }, encoding: 'utf8', timeout: 20000 }); }
  let r = run('d.bewerkCollectie({partnerTrips:"lijst",reisAanvragen:"lijst",lifestyle:"kaart"},s=>Object.assign(s,' + JSON.stringify(data()) + '),{duurzaam:true});process.exit(0)');
  assert.equal(r.status, 0, r.stderr);
  const actie = "const boek=require('./server/kern/reisbureau-aanvraag')({crypto:require('node:crypto'),nu:()=>new Date().toISOString(),bewerkCollectie:d.bewerkCollectie});";
  const call = 'await boek(' + JSON.stringify(sess) + ',"A",' + JSON.stringify(invoer) + ')';
  r = run(actie + '(async()=>{const r=' + call + ';assert.equal(r.status,503);assert.equal((d.db.data.reisAanvragen||[]).length,0);process.exit(0)})()', 'schrijf-verloren');
  assert.equal(r.status, 0, r.stderr);
  r = run(actie + '(async()=>{const r=' + call + ';assert.equal(r.ok,true);process.kill(process.pid,"SIGKILL")})()');
  assert.equal(r.signal, 'SIGKILL', r.stderr);
  r = run(actie + '(async()=>{const r=' + call + ';assert.equal(r.status,409);assert.equal(d.db.data.reisAanvragen.length,1);assert.equal(d.db.data.reisAanvragen[0].voorbereiding.id,"0123abcd");process.exit(0)})()');
  assert.equal(r.status, 0, r.stderr);
});
