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
