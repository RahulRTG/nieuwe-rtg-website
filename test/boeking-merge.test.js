/* Zuivere contractgrenzen van de expliciete SQLite-boekingenmerge. Echte
   opslag, poll en rollback staan in boeking-opslag.test.js. Geen PG-server. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { merge3, itemSleutel } = require('../server/db/merge');
const { voegVeilig } = require('../server/pg/verzoekmerge');
const voeg = (b, o, t) => merge3(b, o, t, undefined, undefined, 'boekingen');
const rij = (ref, extra = {}) => ({ ref, status: 'bevestigd', paid: false, ...extra });
const conflict = fn => assert.throws(fn, { code: 'BOEKING_MERGE_CONFLICT' });

test('Boekingenmerge: onafhankelijke refs blijven heel en nieuwe afspraken blijven voor de basis', () => {
  const b = [rij('A'), rij('D')];
  const o = [rij('LOKAAL'), rij('A', { notitie: 'eigen wijziging' }), rij('D')];
  const t = [rij('EXTERN'), rij('A'), rij('D', { status: 'afgerond' })];
  const voor = structuredClone([b, o, t]);
  assert.deepEqual(voeg(b, o, t), [o[0], t[0], o[1], t[2]]);
  assert.deepEqual([b, o, t], voor, 'de merge muteert geen van de drie bronbeelden');
});

test('Boekingenmerge: gelijke en eenzijdige wijzigingen behouden hun exacte lijst, inclusief oude dubbelen', () => {
  const b = [rij('A')], o = [rij('A', { status: 'afgerond' }), rij('A')];
  assert.deepEqual(voeg(b, o, b), o);
  assert.deepEqual(voeg(b, b, o), o);
  assert.deepEqual(voeg(b, o, structuredClone(o)), o);
  assert.deepEqual(voeg(undefined, o, undefined), o);
});

test('Boekingenmerge: eenzijdige en gezamenlijke verwijdering werken naast onafhankelijke toevoegingen', () => {
  const b = [rij('A'), rij('B')], o = [rij('LOKAAL'), rij('B')], t = [rij('EXTERN'), ...b];
  assert.deepEqual(voeg(b, o, t), [o[0], t[0], rij('B')]);
  assert.deepEqual(voeg(b, t, o), [t[0], o[0], rij('B')]);
  assert.deepEqual(voeg(b, [rij('LOKAAL')], [rij('EXTERN')]), [rij('LOKAAL'), rij('EXTERN')]);
});

test('Boekingenmerge: dezelfde afspraak levert geen hybride status, betaling of geneste inhoud', () => {
  const b = [rij('A', { service: { duurMin: 60, naam: 'oud' } })];
  const o = [{ ...b[0], status: 'geannuleerd' }];
  const t = [{ ...b[0], paid: true }];
  conflict(() => voeg(b, o, t));
  conflict(() => voeg(b, t, o));
  conflict(() => voeg(b, [{ ...b[0], service: { duurMin: 30, naam: 'oud' } }],
    [{ ...b[0], service: { duurMin: 60, naam: 'nieuw' } }]));
  assert.deepEqual(voeg(b, o, structuredClone(o)), o, 'dezelfde nieuwe toestand is onbetwist');
});

test('Boekingenmerge: verwijderen tegenover wijzigen en verschillende nieuwe inhoud onder dezelfde ref conflicteren', () => {
  const b = [rij('A')], o = [rij('A', { status: 'afgerond' })];
  conflict(() => voeg(b, [], o)); conflict(() => voeg(b, o, []));
  conflict(() => voeg([], b, o)); conflict(() => voeg(undefined, b, o));
  assert.deepEqual(voeg([], b, structuredClone(b)), b);
});

test('Boekingenmerge: ambiguë referenties worden nooit stil ontdubbeld, gecast of door id vervangen', () => {
  const b = [rij('A')], o = [rij('LOKAAL'), ...b], t = [rij('EXTERN'), ...b];
  for (const extra of [rij('A'), { id: 'mist-ref' }, rij(''), rij('  '), rij(1), rij(null), null]) {
    for (const kant of [0, 1, 2]) {
      const delen = structuredClone([b, o, t]); delen[kant].push(extra);
      conflict(() => voeg(...delen));
    }
  }
  conflict(() => voeg([], [rij(1)], [rij('1')]));
  for (const waarde of [null, {}, 'geen lijst']) conflict(() => voeg(b, o, waarde));
  const beide = [rij('A', { id: 'los-id' })];
  conflict(() => voeg(b, beide, [rij('A', { id: 'ander-id' })]));
});

test('Boekingenmerge: een gelijktijdige herschikking wordt niet als gewone toevoeging geïnterpreteerd', () => {
  const b = [rij('A'), rij('B')], o = [b[1], b[0]], t = [rij('EXTERN'), ...b];
  conflict(() => voeg(b, o, t)); conflict(() => voeg(b, t, o));
  assert.deepEqual(voeg(b, o, b), o, 'een onbetwiste herschikking blijft behouden');
});

test('Boekingenmerge: andere collecties, diagnostische paden, geneste refs en PG behouden hun contract', () => {
  const b = [rij('A')], o = [rij('LOKAAL'), ...b], t = [rij('EXTERN'), ...b];
  assert.equal(itemSleutel(rij('A')), null, 'de algemene identiteit krijgt geen ref-alias');
  assert.deepEqual(merge3(b, o, t), o);
  assert.deepEqual(merge3(b, o, t, undefined, 'boekingen'), o, 'het logpad geeft geen opt-in');
  for (const collectie of ['orders', 'payBoekingen', 'bankBoekingen', 'andere'])
    assert.deepEqual(merge3(b, o, t, undefined, undefined, collectie), o);
  assert.deepEqual(merge3({ boekingen: b }, { boekingen: o }, { boekingen: t }, undefined, undefined, 'andere'),
    { boekingen: o });
  assert.throws(() => voegVeilig(b, o, t, 'boekingen'), { code: 'PG_REQUEST_CONFLICT' });
  assert.deepEqual(merge3([{ id: 'A', n: 1 }], [{ id: 'A', n: 2 }], [{ id: 'A', n: 3 }]),
    [{ id: 'A', n: 2 }], 'de algemene id-merge behoudt haar bestaande keuze');
});
