/* Afzonderlijke requestkopieen gebruiken de bestaande opslagtransactie.
   Dit is een opslagprotocolproef, geen vervanging van echte PostgreSQL-kwalificatie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opslag, db } = require('./lib/verzoekopslag');
const context = require('../server/db/verzoekcontext');
const { maakToestellen } = require('../server/kern/identiteit/toestellen');
function fixture() {
  const o = opslag({ toestelregister: {}, toesteluitdaging: {} });
  const t = maakToestellen({ db, save: () => context.noteerSave(), bewerkCollectie: o.stap });
  const paar = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = paar.publicKey.export({ format: 'jwk' });
  const teken = nonce => crypto.sign('sha256', Buffer.from(nonce), {
    key: paar.privateKey, dsaEncoding: 'ieee-p1363'
  }).toString('base64url');
  const uitdaging = () => o.verzoek(() => t.uitdaging('user-1'));
  const bind = nonce => t.bind('user-1', jwk, teken(nonce), 'Telefoon');
  return { o, t, uitdaging, bind };
}
for (const actie of ['herbinden', 'hernoemen']) {
  test('een oude requestkopie kan een inmiddels ingetrokken toestel niet ' + actie, async () => {
    const { o, t, uitdaging, bind } = fixture();
    const eerste = await uitdaging();
    const r = await o.verzoek(() => bind(eerste.nonce));
    assert.equal(r.ok, true);
    const u = await uitdaging();
    let verder, begonnen;
    const wacht = new Promise(resolve => { verder = resolve; });
    const klaar = new Promise(resolve => { begonnen = resolve; });
    const oud = o.verzoek(async () => {
      assert.equal(t.lijst('user-1').length, 1);
      begonnen(); await wacht;
      return actie === 'herbinden' ? bind(u.nonce) : t.noem('user-1', r.toestelId, 'Nieuw');
    });
    await klaar;
    assert.equal((await o.verzoek(() => t.trekIn('user-1', r.toestelId))).ok, true);
    verder();
    assert.ok((await oud).error);
    const rij = Object.values(o.bewaard('toestelregister'))[0];
    assert.ok(rij.ingetrokkenOp);
    assert.equal(rij.naam, 'Telefoon');
  });
}
test('registermutaties publiceren niets bij een geweigerde opslagcommit', async () => {
  let weigeren = false;
  const los = require('./lib/los-geheugen')({}, () => { if (weigeren) throw new Error('opslag dicht'); });
  const t = maakToestellen(los);
  const id = 'a'.repeat(32);
  los.db.data.toestelregister = { ['user-1|' + id]: { lidKey: 'user-1', toestelId: id, naam: 'Oud', ingetrokkenOp: null } };
  weigeren = true;
  assert.throws(() => t.noem('user-1', id, 'Nieuw'), /opslag dicht/);
  assert.throws(() => t.trekIn('user-1', id), /opslag dicht/);
  assert.equal(t.naamVan('user-1', id), 'Oud');
  assert.equal(t.lijst('user-1').length, 1);
});
test('lege registerlezingen maken geen opslag aan', () => {
  const los = require('./lib/los-geheugen')(), t = maakToestellen(los);
  assert.deepEqual(t.lijst('user-1'), []);
  assert.equal(t.naamVan('user-1', 'a'.repeat(32)), null);
  assert.equal(t.publiekeSleutelVan('user-1', 'a'.repeat(32)), null);
  assert.deepEqual(los.db.data, {});
});

test('sessiecontext en toestel worden samen teruggedraaid als de bindcommit faalt', async () => {
  const los = require('./lib/los-geheugen')({}, () => {
    if (Object.keys(los.db.data.toestelregister || {}).length) throw new Error('bindcommit geweigerd');
  });
  const t = maakToestellen(los);
  const sessies = require('../server/kern/identiteit/sessieregister').maakSessieregister(los);
  const sid = 'abcdefghijkl';
  sessies.open(sid, 'user-1', {});
  const paar = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = paar.publicKey.export({ format: 'jwk' });
  const { nonce } = t.uitdaging('user-1');
  const sig = crypto.sign('sha256', Buffer.from(nonce), { key: paar.privateKey,
    dsaEncoding: 'ieee-p1363' }).toString('base64url');
  await assert.rejects(t.bind('user-1', jwk, sig, 'Telefoon', {
    voor: ({ toestelId, sessiecontext }) => {
      const uit = sessies.vulIn(sessiecontext, sid, { sleutelbinding: {
        keyRef: toestelId, schema: 'rtg-bezitsbewijs-v1', herkomst: {
          bron: 'toestelsleutel', methode: 'cryptografisch', vastgesteldOp: new Date().toISOString(), regelversie: 'blok3'
        }
      } });
      assert.equal(uit.ok, true);
      assert.ok(sessiecontext[sid].context.sleutelbinding);
      return {};
    }
  }), /bindcommit geweigerd/);
  assert.deepEqual(t.lijst('user-1'), []);
  assert.equal(sessies.lees(sid).context.sleutelbinding, undefined);
});


test('uitgifte vanuit oude requestkopie brengt een verbruikte uitdaging niet terug', async () => {
  const { o, t, uitdaging, bind } = fixture();
  const eerste = await uitdaging();
  let verder, begonnen;
  const wacht = new Promise(resolve => { verder = resolve; });
  const klaar = new Promise(resolve => { begonnen = resolve; });
  const oud = o.verzoek(async () => {
    assert.equal(db.data.toesteluitdaging['user-1'].nonce, eerste.nonce);
    begonnen(); await wacht;
    return t.uitdaging('user-2');
  });
  await klaar;
  assert.equal((await o.verzoek(() => bind(eerste.nonce))).ok, true);
  verder();
  const tweede = await oud;
  assert.equal(o.bewaard('toesteluitdaging')['user-1'], undefined);
  assert.equal(o.bewaard('toesteluitdaging')['user-2'].nonce, tweede.nonce);
  assert.ok((await o.verzoek(() => bind(eerste.nonce))).error);
});
test('afgewezen uitgifte bewaart geen nieuwe uitdaging en vervangt geen bestaande', () => {
  const begin = { toesteluitdaging: { 'user-1': { nonce: 'bestaand', tot: Date.now() + 120000 } } };
  const los = require('./lib/los-geheugen')(begin, () => { throw new Error('uitgifte geweigerd'); });
  const t = maakToestellen(los);
  assert.throws(() => t.uitdaging('user-1'), /uitgifte geweigerd/);
  assert.equal(los.db.data.toesteluitdaging['user-1'].nonce, 'bestaand');
  assert.throws(() => t.uitdaging('user-2'), /uitgifte geweigerd/);
  assert.equal(los.db.data.toesteluitdaging['user-2'], undefined);
});
