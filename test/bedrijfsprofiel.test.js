'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { profielVan, vormenVan, capsVan } = require('../server/kern/werkvormen');
const db = () => ({ data: { supplierTypes: { hotel: { caps: ['bookings', 'doors'] } }, thuisHuizen: {} } });
const zaak = () => ({ code: 'HOTEL-A', org: 'ORG-A', type: 'hotel', rooms: [{ id: 'K1' }],
  menu: [{ naam: 'Privé recept' }], fleet: [{ kenteken: 'GEHEIM' }], staff: [{ naam: 'Privé medewerker' }, { naam: 'Tweede' }] });

test('samengesteld hotel verklaart verblijf, restaurant en vervoer uit dezelfde capabilitybron', () => {
  const d = db(), s = zaak(), voor = JSON.stringify([d, s]), p = profielVan(d, s);
  assert.deepEqual(p.activiteiten.map(a => a.id), ['vervoer', 'horeca', 'verblijf', 'kassa', 'werkgever']);
  assert.deepEqual(p.activiteiten.find(a => a.id === 'verblijf').bronnen, ['genre:bookings', 'zaak:rooms']);
  assert.deepEqual(p.kandidaatCaps, capsVan(d, s).sort());
  assert.equal(p.bevoegdheidsclaim, false);
  assert.equal(p.operationeelBewezen, false);
  assert.equal(JSON.stringify([d, s]), voor);
  assert.doesNotMatch(JSON.stringify(p), /Privé|GEHEIM|K1|Tweede/);
});

test('profiel is deterministisch, contextgebonden en wijzigt bij starten of stoppen activiteit', () => {
  const d = db(), s = zaak(), p = profielVan(d, s);
  assert.deepEqual(profielVan(d, s), p);
  assert.notEqual(profielVan(d, { ...s, code: 'HOTEL-B' }).versie, p.versie);
  assert.notEqual(profielVan(d, { ...s, org: 'ORG-B' }).versie, p.versie);
  s.fleet = [];
  const na = profielVan(d, s);
  assert.notEqual(na.versie, p.versie);
  assert.equal(na.kandidaatCaps.includes('rides'), false);
  s.settings = { extraVormen: ['vervoer'] };
  assert.deepEqual(profielVan(d, s).activiteiten.find(a => a.id === 'vervoer').bronnen, ['instelling:extraVormen']);
});

test('projectie kan de gedeelde regels niet muteren; onbekend genre blijft expliciet onbekend', () => {
  const d = db(), s = zaak();
  const p = profielVan(d, s);
  p.activiteiten[0].caps.push('beheer');
  vormenVan(d, s)[0].caps.push('beheer');
  assert.equal(capsVan(d, s).includes('beheer'), false);
  assert.equal(profielVan(d, { code: 'X', type: 'bestaat-niet' }).typeBekend, false);
  assert.equal(profielVan(d, null), null);
});

test('externe verblijfsbron telt alleen bij de eigen zaak; geen persoonsgegevens in de herkomst', () => {
  const d = db(), s = { code: 'X', type: 'onbekend', staff: [{}, {}] };
  d.data.thuisHuizen.A = { host: 'zaak:ANDER', gast: 'NIET-DELEN' };
  assert.equal(profielVan(d, s).activiteiten.some(a => a.id === 'verblijf'), false);
  d.data.thuisHuizen.B = { host: 'zaak:X', gast: 'OOK-NIET-DELEN' };
  assert.deepEqual(profielVan(d, s).activiteiten.find(a => a.id === 'verblijf').bronnen, ['relatie:thuisHuizen']);
  assert.doesNotMatch(JSON.stringify(profielVan(d, s)), /NIET-DELEN/);
});
