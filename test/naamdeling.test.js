'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
require('../public/shared/naamdeling');
const N = globalThis.RTGNaamdeling, maak = require('../server/kern/naamdeling');
const ja = { authority: () => true };
async function fixture() {
  const a = await N.maak('a'), b = await N.maak('b');
  let storing = false;
  const los = require('./lib/los-geheugen')({ naamDelen: {}, connections: [{ a: 'a', b: 'b', status: 'accepted' }],
    blocks: [], connectionBlocks: {}, toestelregister: {
      'a|a1': { lidKey: 'a', toestelId: 'a1', naamJwk: a.publieke },
      'b|b1': { lidKey: 'b', toestelId: 'b1', naamJwk: b.publieke }
    } }, () => { if (storing) throw new Error('opslag dicht'); });
  los.bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db: los.db, save: los.save,
    saveDuurzaam: () => { los.save(); return { duurzaam: true }; } });
  const d = maak(los);
  async function bereid() {
    const p = await d.bereid('a', 'a1', 'b', ja);
    assert.equal(p.ok, true);
    const envelopes = {};
    for (const o of p.ontvangers) envelopes[o.context.toestel] = await N.versleutel(a, o.sleutel, o.context, 'Mijn naam');
    return { p, envelopes };
  }
  async function deel() {
    const { p, envelopes } = await bereid();
    assert.equal((await d.activeer('a', 'a1', p.id, envelopes, ja)).ok, true);
    return p;
  }
  return { a, b, d, los, bereid, deel, storing: () => { storing = true; } };
}
test('naamlaag levert alleen E2E envelopes, toestemming en verwijdering lopen bij de eigenaar', async () => {
  const f = await fixture(), p = await f.deel();
  const r = await f.d.lees('b', 'b1', ja);
  assert.equal(r.namen.length, 1);
  assert.equal(await N.ontsleutel(f.b, r.namen[0].afzenderSleutel, r.namen[0].context, r.namen[0].envelop), 'Mijn naam');
  assert.ok(!JSON.stringify(f.los.db.data).includes('Mijn naam'));
  assert.equal((await f.d.lees('a', 'b1', ja)).status, 403);
  assert.equal((await f.d.trekIn('b', p.id, ja)).status, 403);
  assert.equal((await f.d.trekIn('a', p.id, ja)).ok, true);
  assert.deepEqual((await f.d.lees('b', 'b1', ja)).namen, []);
  assert.deepEqual(f.los.db.data.naamDelen[p.id].envelopes, {});
  await f.deel(); f.d.vergeet('b');
  assert.deepEqual(f.los.db.data.naamDelen, {});
});
for (const wijziging of ['intrekking', 'contact', 'ontvanger', 'afzender', 'blokkade']) {
  test('voorbereide naamdeling weigert na wijziging: ' + wijziging, async () => {
    const f = await fixture(), { p, envelopes } = await f.bereid(), s = f.los.db.data;
    if (wijziging === 'intrekking') await f.d.trekIn('a', p.id, ja);
    if (wijziging === 'contact') s.connections = [{ a: 'a', b: 'b', status: 'accepted', naamRelatieId: 'nieuw' }];
    if (wijziging === 'ontvanger') s.toestelregister['b|b1'].ingetrokkenOp = 'nu';
    if (wijziging === 'afzender') s.toestelregister['a|a1'].ingetrokkenOp = 'nu';
    if (wijziging === 'blokkade') s.connectionBlocks.a = { b: true };
    assert.equal((await f.d.activeer('a', 'a1', p.id, envelopes, ja)).status, 403);
  });
}
test('onbekende autorisatie, opslagstoring, plaintext, ontbrekende envelope en replay geven geen vrijgave', async () => {
  const f = await fixture(), { p, envelopes } = await f.bereid();
  for (const c of [undefined, {}, { authority: () => false }, { authority: () => { throw Error('uitval'); } }])
    assert.equal((await f.d.activeer('a', 'a1', p.id, envelopes, c)).status, 403);
  assert.equal((await f.d.activeer('a', 'a1', p.id, {}, ja)).status, 403);
  assert.equal((await f.d.activeer('a', 'a1', p.id, { b1: { ...envelopes.b1, naam: 'plaintext' } }, ja)).status, 403);
  f.storing();
  assert.throws(() => f.d.activeer('a', 'a1', p.id, envelopes, ja), /opslag dicht/);
  assert.equal(f.los.db.data.naamDelen[p.id].status, 'klaarzetten');
});
test('vervangen sluit oude afleveringen, intrekking en gewijzigde contacten sluiten ook het leespad', async () => {
  const f = await fixture();
  const oud = await f.deel(); await f.deel();
  assert.equal(f.los.db.data.naamDelen[oud.id].status, 'ingetrokken');
  assert.equal((await f.d.lees('b', 'b1', ja)).namen.length, 1);
  f.los.db.data.connections[0].naamRelatieId = 'hernieuwd-contact';
  assert.deepEqual((await f.d.lees('b', 'b1', ja)).namen, []);
});


test('alle naamroutes passeren header-, body- en dubbeltikcache zonder antwoord te bewaren', () => {
  const { EventEmitter } = require('node:events');
  const caches = [require('../server/lib/idem-poort')(), require('../server/middleware/idempotentie')(),
    require('../server/lib/dubbeltik').maakDubbeltik({ overslaan: req => require('../server/opzet/geldwegen').slaOver(req.path) }).middleware()];
  for (const actie of ['bereid', 'activeer', 'lees']) for (const cache of caches) {
    const pad = '/api/member/naam/delen/' + actie;
    const req = { method: 'POST', path: pad, url: pad, ip: '127.0.0.1', body: { idem: 'zelfde-naamroute' },
      get: n => n === 'idempotency-key' ? 'zelfde-naamroute' : undefined };
    const res = new EventEmitter(), json = () => assert.fail('cache mag geen antwoord geven'); res.json = json;
    let door = 0; cache(req, res, () => { door++; });
    assert.equal(door, 1); assert.equal(res.json, json);
  }
});

test('bewaargrens wist voorbereidingen na vijf minuten en actieve envelopes na dertig dagen zonder nieuw verzoek', async t => {
  const klok = require('../server/lib/klok'), begin = Date.now();
  let tijd = begin;
  t.mock.method(klok, 'datum', () => new Date(tijd));
  const f = await fixture(), actief = await f.deel(), klaar = await f.bereid();
  tijd = begin + 5 * 60000 - 1;
  assert.equal(await f.d.ruimVerlopen(), 0);
  tijd++;
  assert.equal(await f.d.ruimVerlopen(), 1);
  assert.equal(f.los.db.data.naamDelen[klaar.p.id], undefined);
  assert.equal((await f.d.activeer('a', 'a1', klaar.p.id, klaar.envelopes, ja)).status, 403);
  assert.equal((await f.d.lees('b', 'b1', ja)).namen.length, 1, 'actieve naamdeling overleeft de voorbereidingstermijn');
  tijd = begin + 30 * 24 * 3600000 - 1;
  assert.equal(await f.d.ruimVerlopen(), 0);
  tijd++;
  assert.equal(await f.d.ruimVerlopen(), 1);
  assert.equal(f.los.db.data.naamDelen[actief.id], undefined);
  assert.deepEqual((await f.d.lees('b', 'b1', ja)).namen, []);
  assert.equal(await f.d.ruimVerlopen(), 0, 'herhaling wist niets opnieuw');
});

test('opruiming bevestigt geen verwijdering bij een mislukte duurzame opslag', async t => {
  const f = await fixture(), { p } = await f.bereid();
  t.mock.method(require('../server/lib/klok'), 'datum', () => new Date(Date.now() + 6 * 60000));
  f.storing();
  assert.throws(() => f.d.ruimVerlopen(), /opslag dicht/);
  assert.ok(f.los.db.data.naamDelen[p.id], 'de niet-bevestigde mutatie wordt teruggedraaid');
});

test('de bestaande bewaarveger roept de echte naameigenaar aan zonder gebruikersverzoek', async t => {
  const f = await fixture(), { p } = await f.bereid();
  t.mock.method(require('../server/lib/klok'), 'datum', () => new Date(Date.now() + 6 * 60000));
  const v = require('../server/bewaarveger').maakBewaarveger({ db: f.los.db, save: f.los.save,
    accounts: { listByVerification: () => [] }, naamVeeg: () => f.d.ruimVerlopen() });
  assert.deepEqual((await v.veeg()).naamdeling, { verwijderd: 1 });
  assert.equal(f.los.db.data.naamDelen[p.id], undefined);
});
