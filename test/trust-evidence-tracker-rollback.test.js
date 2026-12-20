'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const tracker = require('../server/db/mutatietracker');
const { maakStore } = require('../server/kern/bewijsvlak/v3-store');
const { maakLedger } = require('../server/kern/bewijsvlak/ledger');

for (const bewaakt of [false, true]) {
  test('store herstelt RAM na savefout, tracker=' + bewaakt, () => {
    const raw = { trustEvidence: { v3: {} } }, data = bewaakt ? tracker.bewaak(raw) : raw;
    const store = maakStore({ stateFor: () => data.trustEvidence.v3,
      save() { throw new Error('opslag geweigerd'); } });
    assert.throws(() => store.put('evidence', 'e1', { id: 'e1', waarde: 1 }), /opslag geweigerd/);
    assert.equal(store.get('evidence', 'e1'), null);
    assert.deepEqual(raw.trustEvidence.v3.evidence, {});
  });
  test('ledger herstelt RAM na savefout, tracker=' + bewaakt, () => {
    const raw = { trustEvidence: { ledger: [] } }, data = bewaakt ? tracker.bewaak(raw) : raw;
    const ledger = maakLedger({ regelsFor: () => data.trustEvidence.ledger,
      save() { throw new Error('opslag geweigerd'); } });
    assert.throws(() => ledger.append({ boundary: 'test', evidenceRecordId: 'e1' }), /opslag geweigerd/);
    assert.deepEqual(raw.trustEvidence.ledger, []);
  });
}

test('rollback verwijdert geen vervangend store-record of nieuwere ledgerregel', () => {
  const data = tracker.bewaak({ trustEvidence: { v3: {}, ledger: [] } });
  const vervanging = { id: 'e1', waarde: 'ander' };
  const store = maakStore({ stateFor: () => data.trustEvidence.v3,
    save() { data.trustEvidence.v3.evidence.e1 = vervanging; throw new Error('fout'); } });
  assert.throws(() => store.put('evidence', 'e1', { id: 'e1', waarde: 1 }), /fout/);
  assert.deepEqual(store.get('evidence', 'e1'), vervanging);
  const nieuw = { evidenceRecordId: 'e2', boundary: 'test' };
  const ledger = maakLedger({ regelsFor: () => data.trustEvidence.ledger,
    save() { data.trustEvidence.ledger.push(nieuw); throw new Error('fout'); } });
  assert.throws(() => ledger.append({ boundary: 'test', evidenceRecordId: 'e1' }), /fout/);
  assert.deepEqual(data.trustEvidence.ledger.at(-1), nieuw);
  assert.equal(data.trustEvidence.ledger.length, 2);
});

/* LEZEN IS GEEN SCHRIJVEN. De wortel van het bewijsvlak en de meter vulden bij
   elke aanroep hun velden opnieuw in met dezelfde waarde. De aanwijzer meldt elke
   toewijzing, dus elke lezer maakte de hele bewijsbak kandidaat voor de volgende
   opslag: een betaling serialiseerde hem 2,65 keer voor een keer schrijven.
   Mutaties waarmee dit is nagetrokken: zet in plane.js een van de zeven regels
   terug naar `state.x = state.x || ...`, of in metrics.js `s.version = 1`. */
test('lezen uit het bewijsvlak meldt de bewijsbak niet als gewijzigd', () => {
  const { maakPlane } = require('../server/kern/bewijsvlak');
  const data = tracker.bewaak({ trustEvidence: {} });
  const plane = maakPlane({ stateFor: () => data.trustEvidence, save() {} });
  const meting = { capability: 'reservation.request', outcome: 'SUCCEEDED', domainOutcome: 'RESERVATION_REQUESTED', durationMs: 5 };
  plane.measure({ ...meting, measurementKey: 'reservation:R1' });
  tracker.bevestig(tracker.snapshot());
  assert.deepEqual(tracker.snapshot(), [], 'het uitgangspunt is schoon');

  const beeld = plane.snapshot();
  assert.equal(typeof beeld.ledgerRecords, 'number');
  plane.ledger.lijst({ limit: 5 });
  plane.ledger.capacity();
  plane.slo('reservation.request');
  plane.metrics.snapshot();
  plane.transport.stand();
  plane.v3.snapshot();
  assert.deepEqual(tracker.snapshot(), [], 'geen enkele lezing staat bij de aanwijzer als wijziging');

  plane.measure({ ...meting, measurementKey: 'reservation:R2' });
  assert.deepEqual(tracker.snapshot().map(r => r.collectie), ['trustEvidence'], 'een echte wijziging meldt hij nog wel');
});

test('een lege of beschadigde wortel wordt nog steeds aangevuld', () => {
  const { maakPlane } = require('../server/kern/bewijsvlak');
  const raw = { trustEvidence: { metrics: { sequence: '4', version: 0 } } };
  const plane = maakPlane({ stateFor: () => raw.trustEvidence, save() {} });
  plane.metrics.snapshot();
  const t = raw.trustEvidence;
  assert.deepEqual([Array.isArray(t.ledger), typeof t.blobs, Array.isArray(t.outbox), Array.isArray(t.inbox), typeof t.v3],
    [true, 'object', true, true, 'object']);
  assert.deepEqual(t.provenance, { nodes: [], edges: [] });
  assert.equal(t.metrics.version, 1);
  assert.equal(t.metrics.sequence, 4, 'een reeksnummer als tekst wordt een getal');
  assert.equal(typeof t.metrics.startedAt, 'string');
});

/* HET LEESFILTER VOOR DE KOPIE. De claimlijst groeit met elke betaling en wordt
   nooit kleiner; wie er een lijn van vijf records uit zoekt, kopieerde eerst
   alle andere. `list(collectie, kies)` kopieert alleen wat de vraag haalt. Wat
   hieronder vastligt is dat het filter niets anders verandert: zonder filter is
   het de oude lijst, de aanroeper krijgt nog steeds een kopie, en naar buiten
   het bewijsvlak bestaat het filter niet. */
test('de lijst met een leesfilter kopieert alleen wat de vraag haalt', () => {
  const store = maakStore({ state: {} });
  for (const n of [1, 2, 3]) store.put('claims', 'c' + n, { claimId: 'c' + n, n });
  assert.deepEqual(store.list('claims').map(c => c.claimId).sort(), ['c1', 'c2', 'c3'], 'zonder filter de hele lijst');
  const gezien = [];
  const uit = store.list('claims', r => { gezien.push(r); return r.n === 2; });
  assert.deepEqual(uit, [{ claimId: 'c2', n: 2 }]);
  assert.equal(gezien.length, 3, 'het filter ziet elk record een keer');
  assert.ok(Object.isFrozen(gezien[1]), 'en het ziet het opgeslagen record, dat bevroren is');
  assert.notEqual(uit[0], gezien[1], 'de aanroeper krijgt een kopie en niet het opgeslagen record');
  uit[0].n = 99;
  assert.equal(store.get('claims', 'c2').n, 2, 'een wijziging in de kopie raakt de opslag niet');
  assert.deepEqual(store.list('claims', () => 1), [], 'alleen een echte true kiest een record');
});

test('het leesfilter ziet ook wat in de lopende transactie klaarstaat', () => {
  const klaar = [{ type: 'v3-store', collection: 'claims', key: 'v3-store:claims:c9', record: { claimId: 'c9', n: 9 } }];
  const store = maakStore({ state: { claims: { c1: { claimId: 'c1', n: 1 } } },
    transaction: { pending: kies => klaar.filter(kies), active: () => false } });
  assert.deepEqual(store.list('claims', r => r.n === 9), [{ claimId: 'c9', n: 9 }]);
  assert.deepEqual(store.list('claims', r => r.n === 1), [{ claimId: 'c1', n: 1 }]);
});

test('de actuele kop van een claimlijn is dezelfde voor bevroren en teruggelezen claims', () => {
  const { maakResolver } = require('../server/kern/bewijsvlak/v3-resolver');
  const profile = { id: 'p', version: 1, profileDigest: 'd1' };
  const claim = (id, subject, vorig) => ({ claimId: id, subjectRef: { type: 'payment', id: subject },
    requirementProfile: { id: 'p', version: 1, digest: 'd1' }, previousClaimId: vorig || null });
  const lijn = [claim('a1', 'PAY-1'), claim('a2', 'PAY-1', 'a1'), claim('b1', 'PAY-2'), claim('a3', 'PAY-1', 'a2')];
  const anderProfiel = { ...claim('x1', 'PAY-1'), requirementProfile: { id: 'p', version: 2, digest: 'd2' } };
  /* Teruggelezen uit de database: gewone objecten, niet bevroren. */
  const geladen = { claims: Object.fromEntries([...lijn, anderProfiel].map(c => [c.claimId, JSON.parse(JSON.stringify(c))])) };
  /* Vers geschreven: bevroren door put(), en achter de aanwijzer. */
  const data = tracker.bewaak({ trustEvidence: { v3: {} } });
  const vers = maakStore({ stateFor: () => data.trustEvidence.v3 });
  for (const c of [...lijn, anderProfiel]) vers.put('claims', c.claimId, c);
  for (const [naam, store] of [['geladen', maakStore({ state: geladen })], ['vers', vers]]) {
    const resolver = maakResolver({ store, profiles: { get: () => profile }, authorities: {} });
    for (let ronde = 0; ronde < 2; ronde++) {
      assert.equal(resolver.current({ type: 'payment', id: 'PAY-1' }, 'p', 1).claimId, 'a3', naam + ', ronde ' + ronde);
      assert.equal(resolver.current({ type: 'payment', id: 'PAY-2' }, 'p', 1).claimId, 'b1', naam);
      assert.equal(resolver.current({ type: 'payment', id: 'PAY-3' }, 'p', 1), null, naam);
    }
  }
  /* Een teruggelezen claim is niet bevroren en kan dus nog veranderen: zijn
     lijnsleutel wordt daarom niet onthouden. */
  const los = maakResolver({ store: maakStore({ state: geladen }), profiles: { get: () => profile }, authorities: {} });
  assert.equal(los.current({ type: 'payment', id: 'PAY-2' }, 'p', 1).claimId, 'b1');
  geladen.claims.b1.subjectRef.id = 'PAY-3';
  assert.equal(los.current({ type: 'payment', id: 'PAY-2' }, 'p', 1), null);
  assert.equal(los.current({ type: 'payment', id: 'PAY-3' }, 'p', 1).claimId, 'b1');
  /* Een vork blijft een fout, ook nu de lijn eerst gefilterd wordt. */
  vers.put('claims', 'a4', claim('a4', 'PAY-1', 'a2'));
  const resolver = maakResolver({ store: vers, profiles: { get: () => profile }, authorities: {} });
  assert.throws(() => resolver.current({ type: 'payment', id: 'PAY-1' }, 'p', 1), e => e.code === 'CLAIM_LINEAGE_FORK');
});

test('buiten het bewijsvlak bestaat het leesfilter niet', () => {
  const { maakPlane } = require('../server/kern/bewijsvlak');
  const state = { v3: { claims: { c1: { claimId: 'c1', n: 1 }, c2: { claimId: 'c2', n: 2 } } } };
  const plane = maakPlane({ state, save() {} });
  let geroepen = 0;
  const uit = plane.v3.store.list('claims', () => { geroepen++; return false; });
  assert.equal(geroepen, 0, 'een filter van buiten krijgt het opgeslagen record nooit te zien');
  assert.equal(uit.length, 2, 'en de lijst is gewoon de hele lijst, als kopie');
});
