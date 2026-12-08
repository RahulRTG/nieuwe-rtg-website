'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const maak = require('../server/kern/experience/afronding');
const opslagVan = require('../server/kern/experience/opslag');
const { hash } = require('../server/kern/experience/canon');
const tijd = () => '2026-12-08T00:00:00Z';
function stand() { return { previews: { p: { actor: 'a', fingerprint: 'f' } }, idempotency: {},
  evidence: [{ version: 2, actor: 'a', hash: 'vorige' }], lastEvidenceHashByActor: {} }; }
const invoer = () => ({ actor: 'a', previewId: 'p', idemKey: 'sleutel-001', fingerprint: 'f',
  inhoud: { type: 'ExperienceActionExecuted', result: { waarde: 1 } }, basisResultaat: { ok: true, item: { id: 't' } } });

test('een asynchrone voortzetting ontsnapt niet uit een gesloten Experience-werkkopie', async () => {
  const db = { data: {} }; let saves = 0, later;
  const opslag = opslagVan({ db, save: () => { saves++; }, crypto, nu: tijd });
  assert.throws(() => opslag.metWortel({}, () => {
    later = Promise.resolve().then(() => opslag.resumeZet('lid', { world: 'travel' }));
    return later;
  }), /synchrone uitvoering/);
  await assert.rejects(later, /gesloten/);
  assert.deepEqual(db.data, {}); assert.equal(saves, 0);
  opslag.resumeZet('lid', { world: 'work' });
  assert.equal(opslag.resumeLees('lid').world, 'work'); assert.equal(saves, 1);
});
test('afronding wordt volledig berekend zonder de bronstand te wijzigen', () => {
  const r = stand(), voor = JSON.stringify(r), args = invoer();
  const uit = maak({ crypto, tijd })(r, args);
  assert.equal(JSON.stringify(r), voor);
  assert.equal(uit.bewijs.previousHash, 'vorige');
  assert.equal(uit.bewijs.actor, 'a'); assert.equal(uit.ontvangst.previewId, 'p');
  const { hash: ontvangen, ...inhoud } = uit.bewijs;
  assert.equal(hash(crypto, inhoud), ontvangen);
  args.inhoud.result.waarde = 9; args.basisResultaat.item.id = 'anders';
  assert.equal(uit.bewijs.result.waarde, 1); assert.equal(uit.resultaat.item.id, 't');
  uit.resultaat.item.id = 'clientwijziging';
  assert.equal(uit.ontvangst.result.item.id, 't');
});
test('willekeur-, klok-, hash- en serialisatiefouten laten ook de ketenkop onaangeroerd', () => {
  for (const soort of ['random', 'klok', 'hash', 'cyclus']) {
    const r = stand(), voor = JSON.stringify(r), args = invoer(), c = Object.create(crypto);
    const fout = () => { throw new Error('geïnjecteerd'); };
    if (soort === 'random') c.randomBytes = fout;
    if (soort === 'hash') c.createHash = fout;
    if (soort === 'cyclus') args.basisResultaat.zelf = args.basisResultaat;
    assert.throws(() => maak({ crypto: c, tijd: soort === 'klok' ? fout : tijd })(r, args));
    assert.equal(JSON.stringify(r), voor, soort);
  }
});
test('verbruikte previews, vreemde actors en gebruikte sleutels zijn niet opnieuw afrondbaar', () => {
  for (const wijzig of [r => { r.previews.p.actor = 'b'; }, r => { r.previews.p.executedAt = tijd(); },
    r => { r.previews.p.fingerprint = 'ander'; }, r => { r.idempotency['a:sleutel-001'] = {}; },
    r => { delete r.previews.p; }]) {
    const r = stand(); wijzig(r); const voor = JSON.stringify(r);
    assert.equal(maak({ crypto, tijd })(r, invoer()), null);
    assert.equal(JSON.stringify(r), voor);
  }
});
test('een runtime kan de eigenaar van bewijsmetadata niet overschrijven', () => {
  for (const veld of ['id', 'version', 'chain', 'actor', 'recordedAt', 'previousHash', 'hash']) {
    const r = stand(), args = invoer(); args.inhoud[veld] = 'vervalst';
    assert.throws(() => maak({ crypto, tijd })(r, args), /Bewijsmetadata/);
    assert.deepEqual(r, stand());
  }
});
test('de bestaande opslag past één voorbereide afronding toe en bewaart eenmaal', () => {
  const db = { data: {} }; let saves = 0;
  const opslag = opslagVan({ db, save: () => { ++saves; }, crypto, nu: tijd });
  opslag.previewZet('persoon', { id: 'p', fingerprint: 'f', expiresAt: '2026-12-08T01:00:00Z' });
  saves = 0;
  const args = invoer();
  const resultaat = opslag.actieAfronden('persoon', 'p', 'sleutel-001', 'f', args.inhoud, args.basisResultaat);
  assert.equal(resultaat.ok, true); assert.equal(saves, 1);
  assert.equal(opslag.bewijsVoor('persoon').length, 1);
  assert.equal(opslag.bewijsIntegriteitVoor('persoon').valid, true);
  assert.equal(opslag.actieAfronden('persoon', 'p', 'ander-001', 'f', args.inhoud, args.basisResultaat).code, 'PREVIEW_USED');
  assert.equal(saves, 1); assert.equal(opslag.bewijsVoor('persoon').length, 1);
});

test('attention-afronding weigert een ander aandachtspunt en bewaart alleen de eigen toestand', () => {
  const db = { data: {} }; let saves = 0;
  const opslag = opslagVan({ db, save: () => { ++saves; }, crypto, nu: tijd });
  opslag.previewZet('persoon', { id: 'p', fingerprint: 'f', intent: 'attention.acknowledge',
    world: 'travel', expiresAt: '2026-12-08T01:00:00Z', parameters: { attentionId: 'att-eigen', attentionRevision: 'rev-eigen' } });
  const voor = JSON.stringify(db.data), start = saves;
  for (const attention of [null, { id: 'att-vreemd', lifecycle: 'ACKNOWLEDGED' },
    { id: 'att-eigen', lifecycle: 'PRESENTED', revision: 'rev-eigen' },
    { id: 'att-eigen', lifecycle: 'ACKNOWLEDGED', revision: 'rev-verouderd' },
    { id: 'att-eigen', lifecycle: 'ACKNOWLEDGED' }]) {
    assert.throws(() => opslag.actieAfronden('persoon', 'p', 'sleutel-001', 'f', {},
      { ok: true, attention }), /past niet bij/);
    assert.equal(JSON.stringify(db.data), voor); assert.equal(saves, start);
  }
  const attention = { id: 'att-eigen', revision: 'rev-eigen', lifecycle: 'ACKNOWLEDGED', acknowledgedAt: tijd(),
    updatedAt: tijd(), objectRef: { domain: 'travel', type: 'journey', id: 'r' },
    title: 'Alleen in projectie', world: 'work' };
  assert.equal(opslag.actieAfronden('persoon', 'p', 'sleutel-001', 'f', {},
    { ok: true, attention }).ok, true);
  attention.objectRef.id = 'clientwijziging';
  const state = opslag.attentionLees('persoon', 'att-eigen');
  assert.equal(state.revision, 'rev-eigen'); assert.equal(state.world, 'travel'); assert.equal(state.objectRef.id, 'r');
  assert.equal(Object.hasOwn(state, 'title'), false); assert.equal(saves, start + 1);
  assert.equal(opslag.attentionLees('andere-persoon', 'att-eigen'), null);
});
