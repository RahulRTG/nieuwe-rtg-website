'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
function opzet({ classificatie = 'intern', stap = 2, wijzig = () => {}, ontbreekt = false } = {}) {
  const doc = { id: 'doc', key: 'maker', titel: 'Document', soort: 'tekst',
    inhoud: { tekst: 'PRIVE-BRON' }, gedeeldMet: ['lezer'], beheer: { classificatie } };
  let bron = structuredClone(doc), lezingen = 0, saves = 0;
  const basis = { docMet: () => doc, magLezen: require('../server/kern/office/rechten').magLezen, naamVan: k => k };
  if (!ontbreekt) basis.verversDocument = async (id, controle) => {
    assert.equal(id, 'doc'); lezingen++;
    if (lezingen === stap) bron = wijzig(bron);
    return controle(bron);
  };
  const api = require('../server/kern/office/formaten')({ save: () => { saves++; } }, basis);
  return { doc, doe: key => api.exporteer(key || 'lezer', 'doc', { formaat: 'html' }),
    saves: () => saves, lezingen: () => lezingen };
}
for (const classificatie of ['intern', 'vertrouwelijk', 'strikt']) test('Actuele export bewaart markering: ' + classificatie, async () => {
  const x = opzet({ classificatie, wijzig: b => b }); const r = await x.doe('maker');
  assert.equal(r.status, 200); assert.equal(r.classificatie, classificatie);
  assert.match(Buffer.from(r.bestand, 'base64').toString(), /PRIVE-BRON/);
  assert.equal(x.lezingen(), 2); assert.equal(x.saves(), 1); assert.equal(x.doc.uitgaand.length, 1);
});
for (const stap of [1, 2]) for (const [naam, wijzig] of [
  ['leesrecht ingetrokken', b => ({ ...b, gedeeldMet: [] })],
  ['inhoud veranderd', b => ({ ...b, inhoud: { tekst: 'NIEUWE-INHOUD' } })],
  ['classificatie veranderd', b => ({ ...b, beheer: { classificatie: 'vertrouwelijk' } })],
  ['eigenaar veranderd', b => ({ ...b, key: 'ander' })],
  ['document verwijderd', () => null],
  ['bron onbereikbaar', () => { throw Error('PRIVE-BRONFOUT'); }]
]) test('Export weigert ' + naam + ' bij bronlezing ' + stap, async () => {
  const x = opzet({ stap, wijzig }), r = await x.doe();
  assert.equal(r.status, 403, 'een gewijzigde of onzekere documentbron geeft geen exportbestand vrij');
  assert.doesNotMatch(JSON.stringify(r), /PRIVE|bestand/); assert.equal(x.saves(), 0);
  assert.equal(x.doc.uitgaand, undefined, 'geen export registreren na weigering');
});
test('Export zonder actuele documentbron valt gesloten', async () => {
  const x = opzet({ ontbreekt: true }), r = await x.doe();
  assert.equal(r.status, 403); assert.equal(x.saves(), 0);
});
