'use strict';
/* Twee onafhankelijke PG-opslaginstanties; echte rijsloten en rollback.
   Geen bewijs voor Redis-afhandeling of verschillende serverprocessen. */
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'toestelbinding vereist PostgreSQL');
const { maakPg } = require('../server/pg');
const { merge3 } = require('../server/db/merge');
const kluis = require('../server/kluis');
const { maakToestellen } = require('../server/kern/identiteit/toestellen');
const { maakSessieregister } = require('../server/kern/identiteit/sessieregister');
const { idVan } = require('../server/kern/identiteit/toestelsleutels');

test('toestelbinding op onafhankelijke PG-instanties respecteert intrekking en atomair sessieherstel', { timeout: 60000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), instanties = [];
  const type = { toestelregister: 'kaart', toesteluitdaging: 'kaart', sessiecontext: 'kaart' };
  function nieuw() {
    const pg = maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } });
    instanties.push(pg);
    const db = { data: {}, writable: true }, save = () => { throw new Error('geen losse save in deze proef'); };
    const stap = (k, werk) => pg.bewerkCollectie(k, db.data, werk);
    return { pg, db, stap, toestellen: maakToestellen({ db, save, bewerkCollectie: stap }),
      sessies: maakSessieregister({ db, save }) };
  }
  const a = nieuw(), b = nieuw();
  const paar = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = paar.publicKey.export({ format: 'jwk' }), id = idVan(jwk), sid = 'abcdefghijkl';
  const teken = nonce => crypto.sign('sha256', Buffer.from(nonce), { key: paar.privateKey,
    dsaEncoding: 'ieee-p1363' }).toString('base64url');
  async function zaai() {
    const nonce = crypto.randomBytes(24).toString('base64url');
    await a.stap(type, s => {
      s.toestelregister = { ['user-1|' + id]: { lidKey: 'user-1', toestelId: id, jwk, naam: 'Oud', ingetrokkenOp: null } };
      s.toesteluitdaging = { 'user-1': { nonce, tot: Date.now() + 120000 } };
      s.sessiecontext = { [sid]: { lidKey: 'user-1', context: {}, gezienOp: new Date().toISOString() } };
    });
    await b.stap(type, () => {});
    return nonce;
  }
  try {
    await a.pg.schema();
    await t.test('uitgifte op een oude instantie herstelt geen verbruikte uitdaging', async () => {
      const nonce = await zaai();
      assert.equal((await a.toestellen.bind('user-1', jwk, teken(nonce), 'Oud')).ok, true);
      assert.equal(b.db.data.toesteluitdaging['user-1'].nonce, nonce, 'oude kopie bevat nog de uitdaging');
      const nieuw = await b.toestellen.uitdaging('user-2');
      assert.equal(typeof nieuw.nonce, 'string');
      await a.stap(type, s => {
        assert.equal(s.toesteluitdaging['user-1'], undefined);
        assert.equal(s.toesteluitdaging['user-2'].nonce, nieuw.nonce);
      });
      assert.ok((await b.toestellen.bind('user-1', jwk, teken(nonce), 'Oud')).error);
    });
    await t.test('verouderde B-kopie kan na intrekking op A niet herbinden of hernoemen', async () => {
      const nonce = await zaai();
      assert.equal(b.toestellen.lijst('user-1').length, 1);
      assert.equal((await a.toestellen.trekIn('user-1', id)).ok, true);
      assert.equal(b.toestellen.lijst('user-1').length, 1, 'bewust oude lokale kopie');
      assert.ok((await b.toestellen.bind('user-1', jwk, teken(nonce), 'Nieuw')).ingetrokken);
      assert.ok((await b.toestellen.noem('user-1', id, 'Nieuw')).error);
      await a.stap(type, s => {
        assert.ok(s.toestelregister['user-1|' + id].ingetrokkenOp);
        assert.equal(s.toestelregister['user-1|' + id].naam, 'Oud');
      });
    });
    await t.test('afgewezen toestelwrite draait reeds geschreven sessiecontext in dezelfde SQL-transactie terug', async () => {
      const nonce = await zaai();
      await a.pg.pool.query("CREATE FUNCTION toestel_stop() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key = 'toestelregister' THEN RAISE EXCEPTION 'toestelwrite geweigerd'; END IF; RETURN NEW; END $$");
      await a.pg.pool.query('CREATE TRIGGER toestel_stop BEFORE UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION toestel_stop()');
      try {
        await assert.rejects(b.toestellen.bind('user-1', jwk, teken(nonce), 'Nieuw', {
          voor: ({ toestelId, sessiecontext }) => {
            const uit = b.sessies.vulIn(sessiecontext, sid, { sleutelbinding: {
              keyRef: toestelId, schema: 'rtg-bezitsbewijs-v1', herkomst: { bron: 'toestelsleutel',
                methode: 'cryptografisch', vastgesteldOp: new Date().toISOString(), regelversie: 'blok3' }
            } });
            assert.equal(uit.ok, true);
            assert.ok(sessiecontext[sid].context.sleutelbinding);
            return {};
          }
        }), /toestelwrite geweigerd/);
      } finally { await a.pg.pool.query('DROP TRIGGER toestel_stop ON kv'); }
      const c = nieuw();
      await c.stap(type, s => {
        assert.equal(s.toestelregister['user-1|' + id].naam, 'Oud');
        assert.equal(s.sessiecontext[sid].context.sleutelbinding, undefined);
        assert.equal(s.toesteluitdaging['user-1'], undefined, 'challenge blijft eenmalig verbruikt');
      });
    });
  } finally {
    await Promise.allSettled(instanties.map(pg => pg.sluit()));
    await iso.close();
  }
});
