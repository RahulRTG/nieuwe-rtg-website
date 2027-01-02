'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { bouwFormule } = require('../server/kern/office/formulebouw');
const motor = require('../public/shared/rekenmotor');
const rekenen = motor.maak({ ruw: (blad, kol, rij) => kol === 0 ? [10, 20, 30][rij] || '' : '' });
test('formulebouw berekent de gekozen bewerking, zonder stil gekozen waarden', () => {
  for (const [bewerking, waarde] of [['som', 60], ['gemiddelde', 20], ['minimum', 10], ['maximum', 30], ['aantal', 3]]) {
    const r = bouwFormule({ bewerking, van: 'a1', tot: 'a3' });
    assert.equal(r.status, 200); assert.equal(r.ai, false); assert.equal(r.handmatig, false);
    assert.equal(rekenen.waarde(r.voorstel.slice(1)), waarde);
  }
  assert.equal(bouwFormule('tel A1 tot A10 op').voorstel, '=SOM(A1:A10)');
  assert.equal(bouwFormule('gemiddelde A1:A3').voorstel, '=GEM(A1:A3)');
  assert.equal(bouwFormule({ bewerking: 'som', van: 'BH500', tot: 'BH500' }).status, 200);
  const afrond = bouwFormule({ bewerking: 'afronden', cel: 'A1', decimalen: 0 });
  assert.equal(afrond.voorstel, '=AFRONDEN(A1;0)');
  for (const [operator, waarde] of [['>', 'nee'], ['>=', 'ja'], ['<', 'nee'], ['<=', 'ja'], ['=', 'ja'], ['<>', 'nee']]) {
    const r = bouwFormule({ bewerking: 'als', cel: 'A1', operator, drempel: '10,0', ja: 'ja', nee: 'nee' });
    assert.equal(rekenen.waarde(r.voorstel.slice(1)), waarde);
  }
  const r = bouwFormule({ bewerking: 'als', cel: 'A1', operator: '>', drempel: '-1.5', ja: '";SOM(A1:A3)', nee: 'nee' });
  assert.equal(rekenen.waarde(r.voorstel.slice(1)), '";SOM(A1:A3)', 'tekst is geen formule-injectie');
});
test('formulebouw weigert onbekende, onvolledige, te grote en dubbelzinnige invoer', () => {
  for (const vraag of [undefined, null, [], {}, '', 'tel kolom A op', 'geen som A1:A3', 'som A1:A3 behalve A2',
    'afronden A1', 'als A1', 'som A1:A3\n', 'som A0:A3', 'som A1:BI2', 'som A1:A501', 'som A01:A3', 'som B1:A3',
    { bewerking: 'som', van: 'A3', tot: 'A1' }, { bewerking: 'som', van: 'A1', tot: 'A3', extra: true },
    { bewerking: 'afronden', cel: 'A1', decimalen: '' }, { bewerking: 'afronden', cel: 'A1', decimalen: 11 },
    { bewerking: 'afronden', cel: 'A1', decimalen: 1.5 }, { bewerking: 'constructor', van: 'A1', tot: 'A3' },
    { bewerking: { toString: 'geen functie' }, van: 'A1', tot: 'A3' },
    { bewerking: 'als', cel: 'A1', operator: '>', drempel: '1.000,00', ja: 'ja', nee: 'nee' },
    { bewerking: 'als', cel: 'A1', operator: '>', drempel: '1;2', ja: 'ja', nee: 'nee' },
    { bewerking: 'als', cel: 'A1', operator: '>', drempel: '1', ja: '<b>ja</b>', nee: 'nee' }]) {
    const r = bouwFormule(vraag); assert.equal(r.status, 422, JSON.stringify(vraag)); assert.equal(r.voorstel, undefined);
  }
});
for (const stand of ['0', '1']) test('formulebouw bewaart rechten en roept nooit een model aan, AI-uit=' + stand, async () => {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = stand;
  let modellen = 0, opgeslagen = 0;
  const doc = { id: 'd', soort: 'blad', inhoud: { cellen: { A1: '10' } }, beheer: { classificatie: 'strikt' } };
  const kern = require('../server/kern/office/delen')({ save: () => opgeslagen++, schoon: String,
    anthropic: { messages: { create: () => { modellen++; throw Error('Geen model'); } } } },
  { docMet: id => id === 'd' ? doc : null, magSchrijven: (d, key) => key === 'schrijver',
    verversDocument: async (id, controle) => controle(id === doc.id ? structuredClone(doc) : null) });
  const voor = JSON.stringify(doc);
  try {
    for (const key of ['vreemde', 'lezer']) assert.equal((await kern.officeAI(key, 'd', 'formule', 'som A1:A3')).status, 403);
    assert.equal((await kern.officeAI('schrijver', 'ander', 'formule', 'som A1:A3')).status, 404);
    assert.equal((await kern.officeAI('schrijver', 'd', 'formule', 'som A1:A3')).voorstel, '=SOM(A1:A3)');
    assert.equal((await kern.officeAI('schrijver', 'd', 'formule', 'tel kolom A op')).status, 422);
    assert.equal(JSON.stringify(doc), voor); assert.equal(opgeslagen, 0); assert.equal(modellen, 0);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
