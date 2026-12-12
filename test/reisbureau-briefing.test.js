'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../server/kern/reisbureau-briefing');
const bedrijfsbeeld = require('../server/kern/reisbureau-bedrijfsbeeld');
const wens = () => ({ reizigers: 2, dagen: 3, tempo: 'rustig', doelen: ['leren', 'ontmoeten'],
  rollen: ['local', 'hotel'], budgetCenten: 50000, delenMetVerkoper: true });
test('briefing normaliseert, hasht en sluit ongewenste persoonsgegevens uit', () => {
  const b = B.controle({ ...wens(), paspoort: 'niet opslaan', medischeInfo: 'niet opslaan' }).briefing;
  assert.deepEqual(b.rollen, ['hotel', 'local']); assert.ok(b.hash);
  assert.equal(JSON.stringify(b).includes('niet opslaan'), false);
  assert.equal(B.controle({ ...wens(), rollen: ['hotel', 'local'] }).briefing.hash, b.hash);
  const kopie = B.beeld({ ...b, onbekend: 'geheim' }); kopie.rollen.push('taxi');
  assert.equal(b.rollen.length, 2); assert.equal(Object.hasOwn(kopie, 'onbekend'), false);
  assert.deepEqual(B.controle(undefined), { ok: true });
  assert.equal(B.controle({ ...wens(), budgetCenten: null }).briefing.budgetCenten, null);
});
for (const [naam, extra] of [
  ['geen toestemming', { delenMetVerkoper: false }], ['geen dagen', { dagen: 0 }],
  ['geen reizigers', { reizigers: 0 }], ['te veel reizigers', { reizigers: 51 }],
  ['te veel dagen', { dagen: 91 }], ['gebroken bedrag', { budgetCenten: 1.1 }],
  ['negatief bedrag', { budgetCenten: -1 }], ['geldstring', { budgetCenten: '500' }],
  ['geen expliciet budget', { budgetCenten: undefined }], ['onbekend tempo', { tempo: 'automatisch' }],
  ['onbekend doel', { doelen: ['diagnose'] }], ['dubbele rol', { rollen: ['local', 'local'] }],
  ['onbekende rol', { rollen: ['arts'] }], ['verkeerde vorm', { doelen: 'leren' }]
]) test('briefing weigert ' + naam, () => assert.equal(B.controle({ ...wens(), ...extra }).status, 400));
test('wensvergelijking rekent budgetverschil en ontbrekende planning, zonder aantallen of tempo te verzinnen', () => {
  const b = B.controle(wens()).briefing;
  const o = { hash: 'offerte', totaalCenten: 60000, programma: { momenten: [{ id: 'h', rol: 'hotel', dag: 4 }] } };
  const v = B.vergelijk(b, o);
  assert.equal(v.budgetVerschilCenten, -10000); assert.deepEqual(v.ontbrekendeRollen, ['local']);
  assert.deepEqual(v.buitenReisdagen, ['h']); assert.equal(v.briefingHash, b.hash);
  assert.equal(B.vergelijk({ ...b, budgetCenten: null }, o).budgetVerschilCenten, null);
  assert.equal(B.vergelijk(b, { ...o, programma: undefined }).planningAanwezig, false);
  assert.equal(B.vergelijk(undefined, o), undefined);
});
test('bedrijfsbeeld telt actuele offertes één keer per status en vergelijkt alleen geëvalueerde voorbereiding', () => {
  const o = { totaalCenten: 10000, onderdelen: [{ verschuldigdCenten: 8000 }], geldigTot: '2026-12-01',
    programma: { kosten: { voorbereidingMinuten: 90 } } };
  const reizen = [
    { ref: 'a', titel: 'a', status: 'aangevraagd' },
    { ref: 'b', titel: 'b', status: 'aangeboden', offerte: o, economie: { geraamdeBijdrageCenten: -2000 } },
    { ref: 'c', titel: 'c', status: 'geleverd', offerte: o, economie: { geraamdeBijdrageCenten: 1000 }, programmaEvaluatie: { minuten: 60 } },
    { ref: 'd', titel: 'd', status: 'herstel-vereist', offerte: { ...o, programma: undefined }, betaling: { status: 'bezig' }, nazorg: [{ status: 'aangevraagd' }] }
  ];
  const voor = structuredClone(reizen), b = bedrijfsbeeld(reizen, '2026-12-12');
  assert.equal(b.reizen, 4); assert.equal(b.categorieen.aangeboden.offerteCenten, 10000);
  assert.equal(b.categorieen.aangeboden.geraamdeBijdrageCenten, -2000);
  assert.equal(b.categorieen['herstel-vereist'].zonderKostenraming, 1);
  assert.deepEqual(b.voorbereiding, { geraamdMinuten: 90, gemeldMinuten: 60, vergelekenProgrammas: 1 });
  assert.equal(b.opvolging.length, 6); assert.deepEqual(reizen, voor);
  assert.deepEqual(bedrijfsbeeld([], '2026-12-12').opvolging, []);
});
