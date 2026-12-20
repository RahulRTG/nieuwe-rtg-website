'use strict';
/* Echte Agenda-samenstelling en herinneringsronde. Alleen tijd, interval,
   opslagstatus/save en SSE zijn fixtures. Geen HTTP- of PG-commitbewijs. */
const test = require('node:test'), assert = require('node:assert/strict');
const maakAgenda = require('../server/kern/agenda-samenstelling');
process.env.TZ = 'UTC';

function fixture(t, status = false) {
  const nu = new Date(2031, 1, 4, 12, 0), dag = nu.toISOString().slice(0, 10);
  t.mock.method(Date, 'now', () => nu.getTime());
  let ronde, klaar = status, saves = 0;
  t.mock.method(global, 'setInterval', fn => { ronde = fn; return { unref() {} }; });
  const db = { writable: true, data: {} }, meldingen = [];
  const deps = { db, save: () => { saves++; }, crypto: require('node:crypto'),
    bijeen: () => assert.fail('de herinneringsproef roept geen agenda-mutatiebundel aan'),
    codenaamVan: k => k, sseToCustomer: (...args) => meldingen.push(args) };
  if (status !== 'ontbreekt') deps.opslagKlaar = () => klaar;
  const agenda = maakAgenda(deps);
  assert.equal(typeof ronde, 'function', 'de echte samenstelling monteert de herinneringsklok');
  const afspraak = () => ({ id: 'herinnering', titel: 'Eigen afspraak', datum: dag,
    tijd: '12:15', herinner: 30, gedaan: false });
  return { db, dag, agenda, afspraak, meldingen, ronde: () => ronde(),
    status: waarde => { klaar = waarde; }, saves: () => saves,
    dagenVerder: n => { nu.setUTCDate(nu.getUTCDate() + n); } };
}

for (const status of [false, 'ontbreekt']) test('Agenda: gesloten of ontbrekende opslagstatus raakt geen bron (' + status + ')', t => {
  const f = fixture(t, status);
  f.ronde();
  assert.deepEqual(f.db.data, {}, 'ook geen lege agenda aanmaken');
  f.db.data.agendas = { 'lid:eigen': [f.afspraak()] };
  const voor = JSON.stringify(f.db.data);
  f.ronde();
  assert.equal(JSON.stringify(f.db.data), voor, 'geen herinnerdOp vóór opslaggereedheid');
  assert.equal(f.saves(), 0);
  assert.deepEqual(f.meldingen, []);
});

test('Agenda: na gereedheid één herinnering; een replica blijft stil', t => {
  const f = fixture(t);
  f.db.data.agendas = { 'lid:eigen': [f.afspraak()] };
  f.ronde();
  f.status(true); f.db.writable = false; f.ronde();
  assert.equal(f.saves(), 0); assert.deepEqual(f.meldingen, []);
  assert.equal(f.db.data.agendas['lid:eigen'][0].herinnerdOp, undefined);
  f.db.writable = true; f.ronde(); f.ronde();
  assert.equal(f.saves(), 1);
  assert.equal(f.meldingen.length, 1);
  assert.deepEqual(f.meldingen[0].slice(0, 2), ['eigen', 'agenda']);
  assert.equal(f.db.data.agendas['lid:eigen'][0].herinnerdOp, f.dag);
});

test('Agenda: herladen sluit de ronde en hervat uitsluitend de nieuwe bron', t => {
  const f = fixture(t, true);
  f.db.data.agendas = { 'lid:oud': [f.afspraak()] };
  f.ronde();
  const oudeBron = f.db.data, oud = JSON.stringify(oudeBron);
  f.status(false); f.db.data = { agendas: { 'lid:nieuw': [f.afspraak()] } };
  f.ronde();
  assert.equal(f.meldingen.length, 1);
  assert.equal(f.db.data.agendas['lid:nieuw'][0].herinnerdOp, undefined);
  f.status(true); f.ronde(); f.ronde();
  assert.equal(f.saves(), 2);
  assert.deepEqual(f.meldingen.map(x => x[0]), ['oud', 'nieuw']);
  assert.equal(JSON.stringify(oudeBron), oud, 'de verlaten bron blijft ongewijzigd');
});

test('Agenda: bestaande weekherhaling meldt eenmaal per toepasselijke dag', t => {
  const f = fixture(t);
  const afspraak = { ...f.afspraak(), datum: '2031-01-28', herhaal: 'week' };
  f.db.data.agendas = { 'lid:eigen': [afspraak] };
  f.ronde();
  assert.equal(afspraak.herinnerdOp, undefined);
  f.status(true); f.ronde(); f.ronde();
  assert.equal(afspraak.herinnerdOp, f.dag);
  assert.equal(f.meldingen.length, 1);
  f.dagenVerder(1); f.ronde();
  assert.equal(f.meldingen.length, 1, 'geen herinnering tussen twee weekafspraken');
  f.dagenVerder(6); f.ronde(); f.ronde();
  assert.equal(afspraak.herinnerdOp, '2031-02-11');
  assert.equal(f.meldingen.length, 2);
  assert.equal(f.saves(), 2);
});
