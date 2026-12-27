'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/concern/vestiging');
const profiel = require('../server/kern/concern/bedrijfsprofiel');
function omgeving(fabriek = maak) {
  const zaken = {
    HOTEL: { code: 'HOTEL', org: 'groep', type: 'hotel', rooms: [{ id: 'kamer' }], staff: [{}, {}] },
    REST: { code: 'REST', org: 'groep', type: 'restaurant', menu: [{ id: 'menu' }], staff: [{}, {}] },
    TAXI: { code: 'TAXI', org: 'groep', type: 'taxi', fleet: [{ id: 'auto' }], staff: [{}, {}] }
  };
  const db = { data: { supplierTypes: { hotel: { caps: ['bookings'] }, restaurant: { caps: ['menu'] }, taxi: { caps: ['rides'] } } } };
  const ctx = { db, findSupplier: c => zaken[c] || null, save() {}, crypto: require('node:crypto'),
    schoon: (v, n) => String(v || '').trim().slice(0, n), tijdVandaag: () => '2026-12-08',
    /* De eigenaar van de entiteit is beheerder van alle drie de zaken; wat er gebeurt als hij
       dat niet meer is, staat in concern-vestigingzaak.test.js. */
    entiteitVind: id => (id === 'entiteit' ? { id, eigenaar: 'user-1' } : null), beheertZaak: () => true,
    opslag: require('../server/kern/concern/opslag')({ db }) };
  const K = fabriek(ctx), entiteit = { id: 'entiteit', land: 'NL' };
  const a = K.vestigingVind(K.vestigingNieuw(entiteit, { naam: 'Amsterdam' }).vestiging.id);
  const b = K.vestigingVind(K.vestigingNieuw(entiteit, { naam: 'Rotterdam' }).vestiging.id);
  return { K, a, b, zaken, ctx };
}
test('hotel, restaurant en vervoer vormen één herleidbaar profiel over bestaande units', () => {
  const { K, a, b, zaken } = omgeving(); const voor = JSON.stringify(zaken);
  for (const code of ['HOTEL', 'REST', 'TAXI']) assert.equal(K.vestigingUnit(a, code, () => true).ok, true);
  const p = K.vestigingBeeld(a).bedrijfsprofiel;
  assert.deepEqual(p.activiteiten.find(x => x.id === 'verblijf').units, ['HOTEL']);
  assert.deepEqual(p.activiteiten.find(x => x.id === 'horeca').units, ['REST']);
  assert.deepEqual(p.activiteiten.find(x => x.id === 'vervoer').units, ['TAXI']);
  for (const cap of ['bookings', 'menu', 'rides']) assert.ok(p.kandidaatCaps.includes(cap));
  assert.equal(p.bevoegdheidsclaim, false); assert.equal(p.operationeelBewezen, false);
  assert.deepEqual(K.vestigingBeeld(b).bedrijfsprofiel.kandidaatCaps, []);
  assert.equal(JSON.stringify(zaken), voor, 'geen tweede administratie of bronmutatie');
  assert.equal(JSON.stringify(p).includes('kamer'), false, 'geen operationele kamergegevens gekopieerd');
});
test('verplaatsen verandert beide profielen zonder zaakgegevens te wissen', () => {
  const { K, a, b, zaken } = omgeving();
  K.vestigingUnit(a, 'HOTEL', () => true); K.vestigingUnit(a, 'REST', () => true);
  const voor = K.vestigingBeeld(a).bedrijfsprofiel;
  assert.equal(K.vestigingUnit(b, 'REST', () => true).status, 409);
  K.vestigingUnitLos(a, 'REST'); K.vestigingUnit(b, 'REST', () => true);
  const na = K.vestigingBeeld(a).bedrijfsprofiel;
  assert.notEqual(voor.versie, na.versie); assert.equal(na.kandidaatCaps.includes('menu'), false);
  assert.ok(K.vestigingBeeld(b).bedrijfsprofiel.kandidaatCaps.includes('menu'));
  assert.deepEqual(zaken.REST.menu, [{ id: 'menu' }]);
});
test('profiel is volgordevast, contextgebonden en meldt ontbrekende bronnen', () => {
  const { a, ctx } = omgeving(); a.units = ['REST', 'HOTEL'];
  const p = profiel(ctx, a); a.units.reverse(); assert.equal(profiel(ctx, a).versie, p.versie);
  assert.notEqual(profiel(ctx, { ...a, entiteit: 'anders' }).versie, p.versie);
  assert.notEqual(profiel(ctx, { ...a, id: 'andere-plek' }).versie, p.versie);
  a.units.push('WEG'); assert.deepEqual(profiel(ctx, a).ontbrekendeUnits, ['WEG']);
});
test('gesloten vestiging krijgt geen nieuwe activiteit en behoudt haar oude verwijzingen', () => {
  const { K, a, zaken } = omgeving(); K.vestigingUnit(a, 'HOTEL', () => true);
  K.vestigingSluit(a);
  assert.deepEqual(a.losgemaakt, ['HOTEL']);
  assert.equal(K.vestigingUnit(a, 'REST', () => true).status, 409);
  assert.deepEqual(K.vestigingBeeld(a).bedrijfsprofiel.kandidaatCaps, []);
  assert.ok(zaken.HOTEL.rooms.length);
});
test('sluitingsproef faalt als de echte gesloten-poort wordt verwijderd', () => {
  const bestand = require.resolve('../server/kern/concern/vestiging-voorstel');
  const bron = require('node:fs').readFileSync(bestand, 'utf8');
  const zonder = bron.replace("    if (v.gesloten) return { status: 409, error: 'Een gesloten vestiging kan geen nieuwe activiteit opnemen.' };", '');
  assert.notEqual(zonder, bron, 'de mutatie raakt de echte poort');
  const module = { exports: {} };
  require('node:vm').runInNewContext(zonder, { module, require: require('node:module').createRequire(bestand) });
  const bewijs = fabriek => {
    const { K, a } = omgeving(fabriek); K.vestigingSluit(a);
    assert.equal(K.vestigingUnit(a, 'HOTEL', () => true).status, 409);
  };
  const hoofdbestand = require.resolve('../server/kern/concern/vestiging');
  const hoofdmodule = { exports: {} };
  const origineelRequire = require('node:module').createRequire(hoofdbestand);
  require('node:vm').runInNewContext(require('node:fs').readFileSync(hoofdbestand, 'utf8'), {
    module: hoofdmodule, require: naam => naam === './vestiging-voorstel' ? module.exports : origineelRequire(naam)
  });
  bewijs(maak); assert.throws(() => bewijs(hoofdmodule.exports), { code: 'ERR_ASSERTION' });
});

test('koppelvoorstel vergelijkt echte bronprofielen zonder schrijven en verandert bij bronwijziging', () => {
  const { K, a, zaken } = omgeving();
  const voor = JSON.stringify({ a, zaken });
  const b = { actie: 'koppelen', code: 'REST', profielVersie: K.vestigingBeeld(a).bedrijfsprofiel.versie };
  const p = K.vestigingZaakVoorstel(a, b, () => true);
  assert.equal(p.preview, true); assert.equal(p.geactiveerd, false);
  assert.ok(p.verschil.activiteitenToegevoegd.some(x => x.id === 'horeca'));
  assert.ok(p.verschil.capabilitiesToegevoegd.includes('menu'));
  assert.equal(JSON.stringify({ a, zaken }), voor);
  zaken.REST.settings = { extraVormen: ['vervoer'] };
  const gewijzigd = K.vestigingZaakVoorstel(a, b, () => true);
  assert.equal(gewijzigd.huidig.versie, p.huidig.versie, 'niet gekoppelde bron verandert vestiging nog niet');
  assert.notEqual(gewijzigd.voorstel.versie, p.voorstel.versie, 'bevestiging moet ook de nieuwe bron binden');
  const resultaat = K.vestigingUnit(a, 'REST', () => true);
  assert.equal(resultaat.vestiging.bedrijfsprofiel.versie, gewijzigd.voorstel.versie);
  assert.equal(K.vestigingZaakVoorstel(a, b, () => true).status, 409);
  const los = K.vestigingZaakVoorstel(a, { ...b, actie: 'losmaken', profielVersie: gewijzigd.voorstel.versie });
  assert.ok(los.verschil.capabilitiesVerwijderd.includes('menu'));
  assert.deepEqual(a.units, ['REST'], 'ook losmaakvoorstel verandert niets');
});

test('voorstel en uitvoering behouden actuele koppelbevoegdheid, ook bij herhaling', () => {
  const { K, a, b } = omgeving();
  const verzoek = { actie: 'koppelen', code: 'HOTEL', profielVersie: K.vestigingBeeld(a).bedrijfsprofiel.versie };
  assert.equal(K.vestigingZaakVoorstel(a, { ...verzoek, profielVersie: null }, () => true).status, 428);
  assert.equal(K.vestigingZaakVoorstel(a, { ...verzoek, actie: 'verplaats' }, () => true).status, 400);
  assert.equal(K.vestigingZaakVoorstel(a, verzoek, () => false).status, 403);
  K.vestigingUnit(a, 'HOTEL', () => true);
  assert.equal(K.vestigingUnit(a, 'HOTEL', () => false).status, 403);
  assert.equal(K.vestigingZaakVoorstel(b, { ...verzoek, profielVersie: K.vestigingBeeld(b).bedrijfsprofiel.versie }, () => true).status, 409);
});
