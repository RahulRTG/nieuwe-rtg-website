/* ============================================================================
   HET STEMGEHEIM OP EEN ECHTE POSTGRESQL, want daar draait productie op en daar
   gaat de overgang anders: elke verzameling door haar eigen transactie, na elkaar
   en voordat het verkeer begint. Wat er al stond, moet dan ook echt weg zijn uit
   de rij, en een lid dat al stemde moet zijn stem gewoon terugvinden.

   Wat hier niet staat: dat de oude waarde ook van de schijf van de database af is.
   Een vervangen rij blijft daar liggen tot vacuum, en in het WAL-archief langer.
   Draai los: DATABASE_URL=... node --test test/stemgeheim.pg.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
const { VERZAMELINGEN } = require('../server/opzet/stemgeheim-overgang');

const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'het stemgeheim op PostgreSQL vraagt een echte database');

test('PostgreSQL: de start maakt elke oude stem los van de mens, en die vindt zijn stem terug', { skip, timeout: 240000 }, async () => {
  const kluis = require('../server/kluis');
  const { Pool } = require('../server/pgwire');
  const eigen = await require('./lib/living-world-pg-database')(url);
  const pool = new Pool({ connectionString: eigen.url, max: 1 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stempg-'));
  const env = { RTG_DATA_DIR: dir, RTG_STORE: 'postgres', DATABASE_URL: eigen.url, PG_URL: '', RTG_ENC_KEY: '',
    RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), SMTP_URL: '' };
  const lees = async (naam) => {
    const { rows } = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [naam]);
    return rows.length ? JSON.parse(kluis.ontsleutel(rows[0].val)) : null;
  };
  const alles = async () => Object.fromEntries(await Promise.all([...VERZAMELINGEN.map(([naam]) => naam), 'officeDocs'].map(async n => [n, await lees(n)])));
  const schrijf = (naam, waarde) => pool.query("INSERT INTO kv (key, val, ver) VALUES ($1, $2, nextval('kv_ver_seq')) " +
    "ON CONFLICT (key) DO UPDATE SET val = EXCLUDED.val, ver = EXCLUDED.ver, weg = false", [naam, kluis.versleutel(JSON.stringify(waarde))]);
  let srv;
  const goed = async (pad, lijf, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(lijf || {}),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    const body = await r.json().catch(() => ({}));
    assert.equal(r.status, 200, pad + ': ' + JSON.stringify(body).slice(0, 300));
    return body;
  };
  const lid = async (naam) => {
    const r = await goed('/api/auth/register', { name: naam, email: naam.toLowerCase() + '@stem.test', password: 'geheim123', geboortedatum: '1988-03-03' });
    return { token: r.token, key: 'user-' + (await goed('/api/auth/me', {}, r.token)).user.id };
  };
  try {
    srv = await startServer({ env });
    const a = await lid('Anna'), b = await lid('Bram');
    const groep = (await goed('/api/genootschap/richt-op', { naam: 'Stemkring', soort: 'openbaar' }, a.token)).groep.id;
    await goed('/api/genootschap/binnen', { groep }, b.token);
    const beraad = (await goed('/api/beraad/open', { drager: { soort: 'genootschap', id: groep }, vraag: 'Gaan we naar Gent?' }, a.token)).beraad.id;
    await goed('/api/beraad/voorstel', { beraad, tekst: 'Op 12 mei.' }, a.token);
    await goed('/api/beraad/naar-stemmen', { beraad }, a.token);
    await goed('/api/beraad/stem', { beraad, keuze: 'voor' }, a.token);
    await goed('/api/beraad/stem', { beraad, keuze: 'tegen' }, b.token);
    await stop(srv.child); srv = null;

    /* Elke verzameling terug naar de vorm van voor de reparatie. */
    const oud = await alles();
    const ronde = oud.beraad.lijst[0].rondes[0];
    assert.ok(!JSON.stringify(ronde.stemmen).includes('user-'), 'een stem ligt ook hier zonder ledensleutel');
    ronde.stemmen = { [a.key]: 'voor', [b.key]: 'tegen' }; delete ronde.stemmers;
    const uur = '2026-10-03T09:12:44.137Z';
    oud.rijkStemmen = [{ verkiezingId: 'v0', key: a.key, at: uur }, { verkiezingId: 'v0', key: b.key, at: uur }];
    oud.rtfos = { ...oud.rtfos, incidenten: [{ id: 'i1', anoniem: true, melder: null, soort: 'klacht', at: uur }], audit: [{ id: 'a1', wie: 'anoniem', wat: 'melding.nieuw', at: uur }] };
    oud.magnaatOordelen = [{ moment: 'voorbij', moeilijkheid: 'zwaar', dag: 207, oordeel: 'goed', tekst: null, op: '2026-10-01' }];
    oud.magnaatLeven = { [a.key]: { versie: 2, dag: 207, oordelen: { voorbij: 207 } } };
    oud.officeDocs = { doc1: { id: 'doc1', key: b.key, soort: 'formulier', titel: 'Rondvraag', inhoud: { wijze: 'anoniem', vragen: [] } } };
    oud.officeAntwoorden = { doc1: { [a.key]: { om: uur, antwoorden: ['niet best'] } } };
    oud.foundation = { ...oud.foundation, scholen: { S1: { code: 'S1', token: 't', naam: 'De Stembus',
      peilingen: [{ id: 'p1', open: true, stellingen: ['Het gaat goed'], merken: ['0123456789abcdef01234567'], antwoorden: [{ scores: [2], at: '2026-10-03' }] }] } } };
    for (const [naam, laad] of VERZAMELINGEN) assert.equal(laad().nodig(oud[naam], oud), true, 'opzet: ' + naam + ' is niet oud');
    for (const [naam, waarde] of Object.entries(oud)) await schrijf(naam, waarde);

    srv = await startServer({ env });
    const na = await alles();
    for (const [naam, laad] of VERZAMELINGEN) assert.equal(laad().nodig(na[naam], na), false, naam + ' staat nog in de oude vorm');
    assert.deepEqual(na.rijkStemmen.map(s => [s.key, s.at]).sort(), [a, b].map(l => [l.key, '2026-10-03T00:00:00.000Z']).sort());
    assert.ok(!JSON.stringify(na.beraad.lijst[0].rondes[0].stemmen).includes('user-'));
    assert.deepEqual([na.rtfos.incidenten[0].at, na.rtfos.audit.find(x => x.id === 'a1').at], ['2026-10-03T00:00:00.000Z', '2026-10-03T00:00:00.000Z']);
    assert.deepEqual([na.magnaatOordelen[0].dag, na.magnaatLeven[a.key].oordelen], [200, { voorbij: true }]);
    assert.equal(na.officeAntwoorden.doc1[a.key].anoniem, true);
    const p = na.foundation.scholen.S1.peilingen[0];
    assert.deepEqual([p.aantal, p.telling, p.merken.length, p.merken.includes('0123456789abcdef01234567')], [1, [[0, 1, 0, 0, 0]], 1, false]);

    // het lid merkt er niets van: zijn stem is er, hij wijzigt hem, en hij telt een keer
    assert.equal((await goed('/api/beraad/lees', { beraad }, b.token)).beraad.rondes[0].mijnStem, 'tegen');
    await goed('/api/beraad/stem', { beraad, keuze: 'voor' }, b.token);
    await goed('/api/beraad/sluit', { beraad }, a.token);
    const dicht = (await lees('beraad')).lijst[0].rondes[0], u = dicht.uitslag;
    assert.deepEqual([u.voor, u.tegen, u.uitgebracht], [2, 0, 2]);
    assert.deepEqual([dicht.stemmen, dicht.stemmers], [{}, {}], 'na het sluiten staat er geen merkteken meer');

    // een ronde die de vorige versie sloot, raakt de hare kwijt bij de volgende start
    await stop(srv.child); srv = null;
    const later = await lees('beraad');
    Object.assign(later.lijst[0].rondes[0], { stemmen: { ['a'.repeat(32)]: 'voor', ['b'.repeat(32)]: 'voor' }, stemmers: { [a.key]: true, [b.key]: true } });
    await schrijf('beraad', later);
    srv = await startServer({ env });
    const weer = (await lees('beraad')).lijst[0].rondes[0];
    assert.deepEqual([weer.stemmen, weer.stemmers, weer.uitslag], [{}, {}, u]);
  } finally {
    if (srv) await stop(srv.child);
    await pool.end(); await eigen.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
