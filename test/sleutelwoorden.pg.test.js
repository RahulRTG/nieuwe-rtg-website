/* ============================================================================
   DE SLEUTELWOORDEN OP EEN ECHTE POSTGRESQL, want daar draait productie op en
   daar gaan twee dingen anders dan in een lokaal bestand:

   1. het zegel om een oude rij gaat door de collectietransactie van de database,
      bij de start, voordat er een verzoek is;
   2. een verloren opening wordt NA het antwoord in het inlogspoor gezet (zie
      routes/aanmeldgesprek.js), terwijl een verzoek hier zijn hele werkkopie in
      een transactie vastlegt zodra het antwoord klaar is. Staat de regel er niet
      in, dan was "na het antwoord" een regel te laat.

   Wat hier niet staat: dat de oude waarde ook van de schijf van de database af is.
   Een vervangen rij blijft daar liggen tot vacuum, en in het WAL-archief langer.
   Draai los: DATABASE_URL=... node --test test/sleutelwoorden.pg.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
const { WOORDEN, oudeRij, gevraagd } = require('./lib/sleutelwoorden-proef');

const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'de sleutelwoorden op PostgreSQL vragen een echte database');

test('PostgreSQL: de start zegelt een oude rij, en een verloren opening staat in het spoor', { skip, timeout: 180000 }, async () => {
  const kluis = require('../server/kluis');
  const { Pool } = require('../server/pgwire');
  const eigen = await require('./lib/living-world-pg-database')(url);
  const pool = new Pool({ connectionString: eigen.url, max: 1 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-swpg-'));
  const env = { RTG_DATA_DIR: dir, RTG_STORE: 'postgres', DATABASE_URL: eigen.url, PG_URL: '', RTG_ENC_KEY: '',
    RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), SMTP_URL: '' };
  const lees = async (naam) => {
    const { rows } = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [naam]);
    return rows.length ? JSON.parse(kluis.ontsleutel(rows[0].val)) : null;
  };
  const spoor = async () => ((await lees('securityLog')) || []).filter(r => r.kanaal === 'sleutelwoorden').map(r => [r.ok, r.wie]);
  let srv;
  const api = async (pad, lijf, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(lijf || {}),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const gesprek = async () => {
    const { id } = (await api('/api/aanmeld/start')).body;
    const zeg = async (tekst) => (await api('/api/aanmeld/zeg', { id, tekst })).body;
    await zeg('inloggen'); await zeg('oud@rij.test');
    return { zeg, woorden: gevraagd((await zeg('met mijn sleutelwoorden')).tekst).map(p => WOORDEN[p]) };
  };
  try {
    srv = await startServer({ env });
    const reg = await api('/api/auth/register', { name: 'Oude Rij', email: 'oud@rij.test', password: 'geheim123', geboortedatum: '1990-01-01' });
    assert.ok(reg.body.token, JSON.stringify(reg.body).slice(0, 200));
    assert.equal((await api('/api/sleutelwoorden/zet', { woorden: WOORDEN }, reg.body.token)).status, 200);
    await stop(srv.child); srv = null;

    // de rij van dit lid terug naar hoe hij er vroeger lag
    const rij = oudeRij(), alles = await lees('sleutelwoorden'), [id] = Object.keys(alles);
    assert.equal(alles[id].recept, 'sleutelwoorden-v1');
    await pool.query("UPDATE kv SET val=$1, ver=nextval('kv_ver_seq') WHERE key='sleutelwoorden'", [kluis.versleutel(JSON.stringify({ [id]: rij }))]);

    srv = await startServer({ env });
    const na = await lees('sleutelwoorden');
    assert.equal(na[id].recept, 'sleutelwoorden-v1');
    for (const [i, w] of rij.woorden.entries()) {
      assert.equal(na[id].woorden[i].zout, w.zout, 'dezelfde rij');
      assert.ok(!JSON.stringify(na).includes(w.hash), 'zonder de kale waarde');
    }

    const mis = await gesprek();
    await mis.zeg('tulpen en narcis');
    assert.deepEqual(await spoor(), [[false, id]], 'de regel zit in de commit van datzelfde verzoek');
    const goed = await gesprek();
    const klaar = await goed.zeg(WOORDEN[gevraagd((await goed.zeg(goed.woorden.join(' en '))).tekst)[0]]);
    assert.equal(klaar.ingelogd, true, 'het lid merkt niets van de overgang: ' + JSON.stringify(klaar).slice(0, 200));
    assert.deepEqual(await spoor(), [[true, id], [false, id]]);
  } finally {
    if (srv) await stop(srv.child);
    await pool.end(); await eigen.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
