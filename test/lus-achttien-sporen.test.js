/* WAT EEN GEZINSPROFIEL BUITEN ZIJN GEZIN ACHTERLAAT, EN DE RONDE (server/foundation/gezinachttien*.js,
   server/kern/vergeten/gezinsprofiel.js). Zonder server: de modules zelf op een eigen opslag. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { eigenPasskey } = require('../server/foundation/gezinsgezag');
const dag = (jaar, d = 0) => { const x = new Date(Date.now() + d * 86400000); return (x.getUTCFullYear() - jaar) + x.toISOString().slice(4, 10); };

test('1. sollicitatie, vrienden, berichten en bel van dit profiel gaan weg; die van een ander blijven', () => {
  // ZAKT OP: een vergeet die alleen op user-<id> zoekt
  const rij = (id, naam, profielId) => ({ id, name: naam, contact: naam + '@x.nl', note: 'Bel mij', viaRTF: true, rtf: { code: 'AAAAAA', profielId }, cv: { about: 'Ik ben ' + naam }, status: 'nieuw' });
  const chat = (id, naam, profielId) => ({ id, supplierCode: 'ZAAK', applicant: { kind: 'rtf', gezinCode: 'AAAAAA', profielId, naam }, berichten: [{ van: 'sollicitant', wie: naam, tekst: 'Hoi' }, { van: 'werkgever', tekst: 'Dag' }] });
  const db = { data: { applications: { ZAAK: [rij('a', 'Noor', 'p1'), rij('b', 'Sam', 'p2')] }, applyChats: { a: chat('a', 'Noor', 'p1'), b: chat('b', 'Sam', 'p2') },
    talentInteresses: [{ id: 't1', rtf: { code: 'AAAAAA', profielId: 'p1' } }, { id: 't2', rtf: { code: 'AAAAAA', profielId: 'p2' } }],
    connections: [{ a: 'rtf:AAAAAA:p1', b: 'user-9' }, { a: 'rtf:AAAAAA:p2', b: 'user-9' }],
    dms: [{ from: 'Stille Uil', to: 'Rode Vos', text: 'x' }], notifications: { 'rtf:AAAAAA:p1': [{}], 'rtf:AAAAAA:p2': [{}] } } };
  const wis = require('../server/kern/vergeten/gezinsprofiel')({ db });
  for (let i = 0; i < 2; i++) wis('AAAAAA', 'p1', 'Stille Uil'); // twee keer is hetzelfde als een keer
  const d = db.data, alles = JSON.stringify(d);
  assert.ok(!/Noor|Stille Uil|"p1"|AAAAAA:p1/.test(alles), alles);
  assert.equal(d.applications.ZAAK.length, 2, 'de rij van de werkgever blijft staan, zonder persoon');
  assert.deepEqual([d.applications.ZAAK[1].name, d.applyChats.b.berichten.length, d.talentInteresses.length, d.connections.length], ['Sam', 2, 1, 1]);
  assert.equal(d.applyChats.a.berichten.length, 1, 'wat de werkgever schreef is van de werkgever');
  assert.deepEqual(Object.keys(d.notifications), ['rtf:AAAAAA:p2']);
});

test('2. een passkey hangt nooit aan het profiel van een ander', () => {
  const kind = { id: 'k', rol: 'kind', geboren: dag(12) }, ouder = { id: 'o', rol: 'beheerder', account: { userId: 7 } }, tante = { id: 't', rol: 'gast', koppel: { userId: 8 } };
  const g = { eigenaar: { userId: 7 }, profielen: { k: kind, o: ouder, t: tante } };
  assert.deepEqual([eigenPasskey(g, kind, 7), eigenPasskey(g, kind, 8), eigenPasskey(g, kind, 9), eigenPasskey(g, kind, null)], [false, false, true, false]);
  assert.deepEqual([eigenPasskey(g, ouder, 7), eigenPasskey(g, ouder, 9)], [true, false]);
  assert.equal(eigenPasskey(g, { ...kind, geboren: dag(19) }, 9), false, 'vanaf 18 alleen via het eigen account');
});

test('3. de ronde wist wat er al hing, en legt ook vast wat niemand hoort', () => {
  // ZAKT OP: gezinachttien-ronde.js dat alleen bij een verteld bericht bewaart
  const g = { code: 'AAAAAA', eigenaar: { userId: 7 }, profielen: {
    k: { id: 'k', rol: 'kind', naam: 'K', geboren: dag(14, -100), passkey: { userId: 7 }, overgang: { verlooptAt: '2020-01-01T00:00:00.000Z' } } } };
  let bewaard = 0;
  const { ronde } = require('../server/foundation/gezinachttien-ronde')({ G: () => ({ AAAAAA: g }), save: () => bewaard++, nu: () => new Date().toISOString(),
    aanGezinslid() {}, leer: { wis() {}, scholen: () => [] }, ruim: () => 0 });
  assert.equal(ronde().verteld, 0, 'een mijlpaal van langer geleden wordt niet meer verteld');
  assert.equal(bewaard, 1, 'maar wel onthouden');
  assert.deepEqual([g.profielen.k.passkey, g.profielen.k.overgang, !!g.profielen.k.mijlpalen.dertien], [undefined, undefined, true]);
  ronde(); assert.equal(bewaard, 1, 'niets veranderd is niets bewaren');
});
