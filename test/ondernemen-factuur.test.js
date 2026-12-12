'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function wereld() {
  const x = { stand: 'bevestigd', voorstel: 'Werk', akkoord: { door: 'klant' }, bedragMinor: 10000, valuta: 'EUR', decimalen: 2, versie: 3, klantId: 'k' };
  const w = { code: 'WA', entiteitId: 'e', projecten: { p: { id: 'p', praktijkRef: 'kans' } }, kansen: { kans: { praktijk: x } }, klanten: { k: { id: 'k', naam: 'Klant' } } };
  const e = { id: 'e', onderneming: 'o', eigenaar: 'account' }, o = { id: 'o', eigenaar: 'account', supplierCode: 'ZAAK' };
  const kern = { concernWerk: { entiteitVind: () => e }, ondernemingVind: () => o, findSupplier: code => ({ code, name: 'Eigen bedrijf', land: 'NL' }) };
  const f = require('../server/bedrijf/ondernemen-factuur')({ kern, crypto, log() {} });
  const g = { w, l: { rtgKey: 'account' } }, b = { projectId: 'p', betaaltermijn: 30, regels: [{ omschrijving: 'Werk', aantal: 1, stukMinor: 10000, btw: 21 }] };
  return { f, g, b, x, e, o, kern };
}
test('gewijzigde bron, verkoper of klant maakt factuurvoorbeeld ongeldig', () => {
  for (const verander of [a => a.x.versie++, a => a.g.w.klanten.k.naam = 'Nieuw', a => a.o.supplierCode = 'ANDER']) {
    const a = wereld(), p = a.f.voorbereiding(a.g, a.b); assert.equal(p.ok, true);
    verander(a); assert.equal(a.f.boek(a.g, { ...a.b, akkoord: true, bronVersie: p.bronVersie }).status, 409);
  }
});
test('vreemde eigenaar, ontbrekende bron, JPY en niet-geaccepteerd werk zijn geblokkeerd', () => {
  for (const verander of [a => a.e.eigenaar = 'ander', a => a.g.w.entiteitId = null, a => a.x.valuta = 'JPY', a => a.x.akkoord = null]) {
    const a = wereld(); verander(a); assert.ok(a.f.voorbereiding(a.g, a.b).error);
  }
});
test('bestaande factuur blijft leesbaar na annulering of verwijderde klant, met actuele verkoperspoort', () => {
  const a = wereld(); a.x.stand = 'geannuleerd'; a.x.factuurRef = 'F1'; delete a.g.w.klanten.k;
  a.kern.facturatie = { vind: () => ({ id: 'F1', ref: 'werk:WA:p', verkoper: { code: 'ZAAK' } }) };
  assert.equal(a.f.vind(a.g, a.b).factuur.id, 'F1');
  a.o.supplierCode = 'ANDER'; assert.equal(a.f.vind(a.g, a.b).status, 404);
});
test('open meerwerk blokkeert facturatie van de oude afspraak tot het voorstel is afgehandeld', () => {
  const a = wereld(); a.x.wijzigingen = [{ stand: 'voorstel' }];
  assert.equal(a.f.voorbereiding(a.g, a.b).status, 409);
  a.x.wijzigingen[0].stand = 'afgewezen'; assert.equal(a.f.voorbereiding(a.g, a.b).ok, true);
});
