'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const feiten = { ontvanger: 'Team', onderwerp: 'Plan', feiten: 'PRIVE-FEITEN', vervolg: 'Controleer dit.', afzender: 'Maker' };
const opdrachten = ['samenvatten', 'inkorten', 'actiepunten', 'kritisch', 'brief', 'formule',
  'vaste-vertaling', 'herschrijven', 'engels', 'doorschrijven'];
function opzet(opdracht, { classificatie = 'intern', stap = 2, wijzig = b => b, ontbreekt = false } = {}) {
  const doc = { id: 'doc', key: 'maker', soort: 'tekst', titel: 'Document',
    inhoud: { tekst: opdracht === 'vaste-vertaling' ? 'Hallo!' : 'PRIVE-BRON. Plan de vergadering morgen.' },
    bewerkers: ['lezer'], beheer: { classificatie } };
  let bron = structuredClone(doc), lezingen = 0;
  const basis = { docMet: () => doc, ...require('../server/kern/office/rechten'), schoon: v => String(v ?? '') };
  if (!ontbreekt) basis.verversDocument = async (id, controle) => {
    assert.equal(id, 'doc'); lezingen++;
    if (lezingen === stap) bron = wijzig(bron);
    return controle(bron);
  };
  const kern = require('../server/kern/office/schrijfhulp')(basis);
  const vraag = opdracht === 'brief' ? feiten : opdracht === 'formule' ? 'som A1:A3' : 'PRIVE-WENS';
  return { doc, doe: (key = 'lezer') => kern.aiHulp(key, 'doc', opdracht, vraag), lezingen: () => lezingen };
}
for (const opdracht of opdrachten) {
  for (const classificatie of ['intern', 'strikt']) test(opdracht + ' blijft zonder model beschikbaar: ' + classificatie, async () => {
    const x = opzet(opdracht, { classificatie }), voor = structuredClone(x.doc), r = await x.doe('maker');
    assert.equal(r.status, 200); assert.equal(typeof r.voorstel, 'string'); assert.ok(r.voorstel.length);
    assert.equal(x.lezingen(), 2); assert.deepEqual(x.doc, voor, 'voorstel bewaart niets zonder menselijk invoegen');
  });
  for (const stap of [1, 2]) for (const [naam, wijzig] of [
    ['schrijfrecht', b => ({ ...b, bewerkers: [] })],
    ['eigenaar', b => ({ ...b, key: 'ander' })],
    ['inhoud', b => ({ ...b, inhoud: { tekst: 'NIEUWE-BRON' } })],
    ['classificatie', b => ({ ...b, beheer: { classificatie: 'strikt' } })],
    ['verwijdering', () => null], ['bronstoring', () => { throw Error('PRIVE-BRONFOUT'); }]
  ]) test(opdracht + ' weigert gewijzigde ' + naam + ' bij bronlezing ' + stap, async () => {
    const x = opzet(opdracht, { stap, wijzig }), r = await x.doe();
    assert.equal(r.status, 403, 'een gewijzigde of onzekere bron geeft geen schrijfvoorstel vrij');
    assert.doesNotMatch(JSON.stringify(r), /PRIVE|voorstel|werkkaart/);
  });
  test(opdracht + ' weigert ontbrekende documentherlezing', async () => {
    const r = await opzet(opdracht, { ontbreekt: true }).doe();
    assert.equal(r.status, 403); assert.doesNotMatch(JSON.stringify(r), /PRIVE|voorstel|werkkaart/);
  });
}
