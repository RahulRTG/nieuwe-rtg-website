/* SINDS WANNEER HEEFT IEMAND EEN ROL, ZONDER ONDERBREKING (bedrijf/rollen-beleid.js).

   Aan dat begin hangt of een keuze nog geldt: de eigenaar van een entiteit kiest dat
   de werkruimte van haar rekening betaalt, of dat zijn zaak meeleest. Gaat hij weg en
   haalt een ander hem terug, dan kiest hij opnieuw. Maar het begin mag ook niet
   opschuiven als er niets veranderde: dan verviel er iets bij iemand die gewoon bleef.

   Hier staat de rekenregel, met een vaste dag. Wat het in de praktijk doet staat in
   test/zaakketen.test.js en test/entiteitbetaling-vertrek.test.js.

   Draai los: node --test test/werkrol-sinds.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { sinds, magSinds, keuzeGeldt } = require('../server/bedrijf/rollen-beleid');

const DAG = '2026-12-20', NU = '2026-12-20T12:00:00.000Z', BEGIN = '2026-11-01T09:00:00.000Z', LATER = '2026-12-10T09:00:00.000Z';
const lid = (...rollen) => ({ id: 'L1', rollen });

test('1. wat er bij een rol komt te staan als zij opnieuw wordt gezet', () => {
  const directie = { id: 'directie', at: BEGIN };
  for (const [wat, was, wordt, verwacht] of [
    ['dezelfde rol nog eens bewaard', [directie], { id: 'directie' }, BEGIN],
    ['met een einddatum in de toekomst', [directie], { id: 'directie', tot: '2027-03-01' }, BEGIN],
    ['met een begin in het verleden', [directie], { id: 'directie', van: '2026-01-01' }, BEGIN],
    ['die loopt tot en met vandaag', [{ ...directie, tot: DAG }], { id: 'directie' }, BEGIN],
    ['een andere rol', [directie], { id: 'hr' }, NU],
    ['een rol die er niet was', [], { id: 'directie' }, NU],
    ['een rol die gisteren afliep', [{ ...directie, tot: '2026-12-19' }], { id: 'directie' }, NU],
    ['een rol die nog moest beginnen', [{ ...directie, van: '2026-12-21' }], { id: 'directie' }, NU],
    ['een rol die pas later ingaat, begint niet eerder', [directie], { id: 'directie', van: '2027-01-01' }, NU],
    ['de oude rol zegt niet sinds wanneer', [{ id: 'directie' }], { id: 'directie' }, NU],
    ['twee rijen: de oudste telt', [{ ...directie, at: LATER }, directie], { id: 'directie' }, BEGIN],
    ['een rol die op 5 december inging, is er sinds die dag', [{ ...directie, van: '2026-12-05' }], { id: 'directie' }, '2026-12-05T00:00:00.000Z']
  ]) assert.equal(sinds(lid(...was), wordt, NU, DAG), verwacht, wat);
  assert.equal(sinds(null, { id: 'directie' }, NU, DAG), NU, 'een nieuw lid begint nu');
});

test('2. een recht telt pas mee als het er op dat moment al was en sindsdien steeds', () => {
  const had = (rollen, moment = '2026-12-01T10:00:00.000Z', recht = 'werkruimte') => magSinds(lid(...rollen), recht, moment, DAG);
  assert.equal(had([{ id: 'directie', at: BEGIN }]), true);
  assert.equal(had([{ id: 'directie', at: BEGIN }], BEGIN), true, 'op het moment zelf');
  for (const [wat, rollen] of [['de rol kwam later', [{ id: 'directie', at: LATER }]], ['de rol ging later in', [{ id: 'directie', at: BEGIN, van: '2026-12-10' }]],
    ['de rol is afgelopen', [{ id: 'directie', at: BEGIN, tot: '2026-12-19' }]], ['de rol draagt het recht niet', [{ id: 'jurist', at: BEGIN }]],
    ['een rol die niet bestaat', [{ id: 'baas', at: BEGIN }]], ['geen begin bekend', [{ id: 'directie' }]], ['geen rol', []]])
    assert.equal(had(rollen), false, wat);
  assert.equal(had([{ id: 'directie', at: BEGIN }], null), false, 'zonder moment is er niets te vergelijken');
  assert.equal(magSinds(null, 'werkruimte', BEGIN, DAG), false);
});

test('3. een keuze hangt aan de entiteit, aan het lid en aan het moment', () => {
  const w = { entiteitId: 'E1' }, l = lid({ id: 'directie', at: BEGIN }), k = { entiteit: 'E1', lid: 'L1', at: '2026-12-01T10:00:00.000Z' };
  const geldt = (over = {}, wie = l, ruimte = w) => keuzeGeldt(ruimte, { ...k, ...over }, wie, DAG);
  assert.equal(geldt(), true);
  assert.equal(geldt({}, { ...l, toegelatenAt: BEGIN }), true);
  for (const [wat, r] of [['een andere entiteit', geldt({ entiteit: 'E2' })], ['een ander lid', geldt({ lid: 'L2' })], ['geen moment', geldt({ at: null })],
    ['later weer toegelaten', geldt({}, { ...l, toegelatenAt: LATER })], ['niemand staat ervoor in', geldt({}, null)], ['nergens aan gekoppeld', geldt({}, l, {})],
    ['geen keuze', keuzeGeldt(w, undefined, l, DAG)]]) assert.equal(r, false, wat);
});

test('4. de werkruimte onthoudt wie koos, en laat dat los met de keuze of met de entiteit', () => {
  const { betaalwijzeZet, entiteitLos } = require('../server/bedrijf/entiteitkoppeling')({ kern: {}, db: {}, save() {}, log() {}, nu: () => NU });
  const g = { w: { entiteitId: 'E1' }, l: { id: 'L1' } };
  betaalwijzeZet(g, 'entiteit');
  assert.deepEqual(g.w, { entiteitId: 'E1', betaalwijze: 'entiteit', betaalKeuze: { entiteit: 'E1', lid: 'L1', at: NU } });
  betaalwijzeZet(g, 'rekening');
  assert.deepEqual(g.w, { entiteitId: 'E1', betaalwijze: 'rekening' }, 'wie iets anders kiest, laat de vorige keuze niet liggen');
  betaalwijzeZet(g, 'entiteit');
  Object.assign(g.w, { tekenwijze: { wijze: 'bestuur' }, zaakLeest: { zaak: 'Z' }, naam: 'Atelier' });
  entiteitLos(g.w);
  assert.deepEqual(g.w, { entiteitId: null, betaalwijze: 'extern', naam: 'Atelier' });
});

test('5. een goedkeuring vervalt als de rollen van de goedkeurder echt veranderen, en niet als ze opnieuw worden bewaard', () => {
  const { bevoegdheid } = require('../server/bedrijf/uitgave-bewaking')({ dag: () => DAG, regelStand: () => ({}) });
  const w = { entiteitId: 'E1' }, was = { id: 'directie', van: null, tot: null, at: BEGIN }, stempel = bevoegdheid(w, lid(was));
  assert.equal(bevoegdheid(w, lid({ ...was, at: sinds(lid(was), was, NU, DAG) })), stempel, 'dezelfde rol nog eens gezet');
  assert.notEqual(bevoegdheid(w, lid(was, { id: 'hr', van: null, tot: null, at: NU })), stempel, 'een rol erbij');
});
