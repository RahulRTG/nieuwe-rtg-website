'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../server/kern/reisbureau-programma');
const basis = () => ({ naam: 'Samen leren', kosten: { voorbereidingMinuten: 10, uurkostenCenten: 1000, overigeCenten: 0 },
  momenten: [{ id: 'a', rol: 'local', dag: 1, tijd: '23:30', duurMinuten: 60, bufferMinuten: 30 },
    { id: 'b', rol: 'wijnhuis', dag: 2, tijd: '01:00', duurMinuten: 60, bufferMinuten: 0 }] });
const delen = [{ id: 'a' }, { id: 'b' }];
test('planning over middernacht, canonicalisatie en onbekende velden weg', () => {
  const p = basis(); p.momenten.reverse(); p.geheim = 'geen'; p.momenten[0].klant = 'geen';
  const uit = P.controle(p, delen); assert.equal(uit.ok, true);
  assert.deepEqual(uit.programma, basis());
  assert.deepEqual(P.controle(undefined, delen), { ok: true });
});
for (const [naam, wijzig] of [
  ['ontbrekend onderdeel', p => p.momenten.pop()],
  ['dubbel onderdeel', p => { p.momenten[1].id = 'a'; }],
  ['vreemd onderdeel', p => { p.momenten[1].id = 'vreemd'; }],
  ['onbekende rol', p => { p.momenten[0].rol = 'bank'; }],
  ['ongeldige tijd', p => { p.momenten[0].tijd = '25:00'; }],
  ['geen dag nul', p => { p.momenten[0].dag = 0; }],
  ['geen stringkosten', p => { p.kosten.uurkostenCenten = '1000'; }],
  ['geen negatieve kosten', p => { p.kosten.overigeCenten = -1; }],
  ['geen nulduur', p => { p.momenten[0].duurMinuten = 0; }],
  ['geen breukminuten', p => { p.momenten[0].bufferMinuten = 0.1; }],
  ['buffer telt over middernacht', p => { p.momenten[1].tijd = '00:59'; }],
  ['HTML in naam', p => { p.naam = '<b>ervaring</b>'; }],
  ['geen onbegrensde kosten', p => { p.kosten.uurkostenCenten = Number.MAX_SAFE_INTEGER; }]
]) test(naam, () => { const p = basis(); wijzig(p); assert.equal(P.controle(p, delen).status, 400); });
test('alle gevraagde bedrijfstypen, negatieve bijdrage niet verbergen en geen privédata hergebruiken', () => {
  for (const rol of ['hotel', 'appartement', 'dmc', 'concierge', 'taxi', 'activiteit', 'local', 'wijnhuis', 'warenhuis', 'kapper', 'restaurant']) {
    const p = basis(); p.momenten[0].rol = rol; assert.equal(P.controle(p, delen).ok, true);
  }
  const o = { totaalCenten: 100, onderdelen: [{ verschuldigdCenten: 100 }], programma: basis() };
  assert.equal(P.economie(o).geraamdeBijdrageCenten, -167);
  assert.equal(P.economie(o).gemeldeVoorbereidingCenten, null);
  assert.equal(P.publiek(o.programma).kosten, undefined);
  assert.equal(P.hergebruik(o), undefined);
  const her = P.hergebruik(o, { les: 'behouden' }); her.momenten[0].rol = 'taxi';
  assert.equal(o.programma.momenten[0].rol, 'local');
});
