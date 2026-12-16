'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/bedrijf/uitgave-bewaking');
const boek = () => ({ leden: { fi: { id: 'fi', status: 'actief', rollen: [{ id: 'directie', at: '2026-01-01' }] } }, uitgaven: {} });
const basis = { dag: () => '2026-12-16', tekengrensWeigering: ({ l }, u) => l.tekengrensCenten != null && l.tekengrensCenten < u.waardeCenten ? { error: 'Te lage tekengrens' } : null };
test('rekening en factuurnummer blokkeren een duplicaat ongeacht bedrag, naam of indiener', () => {
  const w = boek(); w.uitgaven.a = { id: 'a', factuur: 'INV-2026-40', iban: 'NL91ABNA0417164300', waardeCenten: 12000 };
  assert.equal(maak.dubbel(w, { factuur: ' inv-2026-40 ', iban: 'nl91 abna 0417 1643 00', waardeCenten: 1, begunstigde: 'Andere naam' }).id, 'a');
  for (const invoer of [{ factuur: 'INV-2026-41', iban: w.uitgaven.a.iban }, { factuur: w.uitgaven.a.factuur, iban: 'DE89370400440532013000' },
    { factuur: w.uitgaven.a.factuur }, { iban: w.uitgaven.a.iban }, { factuur: w.uitgaven.a.factuur, iban: 'ongeldig' }]) assert.equal(maak.dubbel(w, invoer), null);
  assert.equal(maak.dubbel(boek(), w.uitgaven.a), null);
});
test('actuele macht, bedrag en functiescheiding bepalen of een bestaande goedkeuring nog telt', () => {
  const w = boek(), a = maak(basis), u = { waardeCenten: 12000, door: { lidId: 'indiener' } };
  const k = { id: 'g1', lidId: 'fi', recht: 'geld.goedkeuren', bijWaardeCenten: 12000, bevoegdheid: a.bevoegdheid(w, w.leden.fi) };
  assert.equal(a.onbruikbaar(w, u, k), null);
  for (const wijzig of [l => l.status = 'uit dienst', l => l.extern = true, l => l.rollen = [],
    l => l.rollen = [{ id: 'directie', tot: '2026-12-15' }], l => l.tekengrensCenten = 100,
    l => l.rollen[0].at = '2026-12-16']) {
    const v = structuredClone(w); wijzig(v.leden.fi); assert.ok(a.onbruikbaar(v, u, k));
  }
  assert.ok(a.onbruikbaar(w, { ...u, waardeCenten: 13000 }, k));
  assert.ok(a.onbruikbaar(w, { ...u, door: { lidId: 'fi' } }, k));
  assert.equal(a.onbruikbaar(w, u, { ...k, vervallen: { reden: 'Dubbele factuur' } }), 'Dubbele factuur');
  const zonderMoment = { ...k }; delete zonderMoment.bevoegdheid;
  assert.equal(a.onbruikbaar(w, u, zonderMoment), null, 'oude goedkeuringen worden opnieuw aan huidige rechten getoetst');
  w.leden.fi.rollen = []; assert.ok(a.onbruikbaar(w, u, zonderMoment));
});
