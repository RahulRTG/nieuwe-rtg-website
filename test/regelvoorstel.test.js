'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { projecteer } = require('../server/bedrijf/regelvoorstel');
const { normaliseer } = require('../server/bedrijf/regel-invoer');
const context = { schoon: (v, n) => v == null ? '' : String(v).trim().slice(0, n),
  RECHTEN: ['recht', 'geld.goedkeuren'], BESLUITSOORTEN: ['prijs'] };
const soorten = { contract: { voorwaarde: 'boven' }, uitgave: { voorwaarde: 'boven' } };
const invoer = b => normaliseer(b, context, soorten);
const bestaand = Object.freeze({ id: 'a', soort: 'contract', bovenCenten: 50000, eist: Object.freeze(['recht']) });
const w = Object.freeze({ code: 'ruimte', valuta: 'EUR', regels: Object.freeze({ a: bestaand }) });

test('regelontwerp is een aparte projectie en wijzigt zelfs geen geneste bestaande regel', () => {
  const p = projecteer({ regelsVersie: 'versie', soort: 'contract', voorstel: {
    regelId: 'a', soort: 'contract', boven: 1000, eist: ['geld.goedkeuren'] } }, w, invoer);
  assert.notEqual(p.werkruimte, w);
  assert.notEqual(p.werkruimte.regels, w.regels);
  assert.equal(p.werkruimte.regels.a.bovenCenten, 100000);
  assert.equal(w.regels.a.bovenCenten, 50000);
  assert.deepEqual(w.regels.a.eist, ['recht']);
});

test('nieuw ontwerp bewaart bestaande regels en kiest een tijdelijke vrije identificatie', () => {
  const bron = Object.freeze({ ...w, regels: Object.freeze({ ...w.regels, '$voorstel': bestaand }) });
  const p = projecteer({ regelsVersie: 'versie', soort: 'contract', voorstel: {
    soort: 'contract', boven: 1000, eist: ['recht'] } }, bron, invoer);
  assert.equal(p.regel.id, '$voorstel_');
  assert.equal(p.werkruimte.regels.$voorstel, bestaand);
  assert.equal(Object.keys(bron.regels).length, 2);
});

test('ontwerp kan niet de soort van een bestaande regel wijzigen', () => {
  assert.equal(projecteer({ regelsVersie: 'versie', soort: 'uitgave', voorstel: {
    regelId: 'a', soort: 'uitgave', boven: 1000, eist: ['recht'] } }, w, invoer).status, 409);
});

test('historisch herstel projecteert serverwaarden zonder historie of huidige regel te wijzigen', () => {
  const was = { bovenCenten: 10000, land: 'NL', afdeling: 'inkoop', besluitSoort: null, eist: ['geld.goedkeuren'] };
  const bron = { ...w, regels: { a: { ...bestaand, historie: [{ was }] } } };
  const voor = JSON.stringify(bron);
  const p = projecteer({ regelsVersie: 'versie', soort: 'contract', voorstel: {
    regelId: 'a', soort: 'contract', herstelIndex: 0 } }, bron, invoer);
  assert.equal(p.regel.bovenCenten, 10000); assert.equal(p.regel.land, 'NL');
  assert.equal(p.regel.afdeling, 'inkoop'); assert.deepEqual(p.regel.eist, ['geld.goedkeuren']);
  assert.equal(p.herstelIndex, 0); assert.equal(JSON.stringify(bron), voor);
  p.regel.eist.push('recht'); assert.deepEqual(was.eist, ['geld.goedkeuren']);
});

test('herstel weigert vervalste inhoud, onbekende index en onvolledige oude scope', () => {
  const bron = { ...w, regels: { a: { ...bestaand, historie: [{ was: {
    bovenCenten: 10000, besluitSoort: null, eist: ['recht'] } }] } } };
  const probeer = extra => projecteer({ regelsVersie: 'versie', soort: 'contract', voorstel: {
    regelId: 'a', soort: 'contract', herstelIndex: 0, ...extra } }, bron, invoer);
  assert.equal(probeer({}).status, 409);
  assert.equal(probeer({ boven: 0 }).status, 400);
  assert.equal(probeer({ herstelIndex: -1 }).status, 400);
  assert.equal(probeer({ herstelIndex: '0' }).status, 400);
  assert.equal(probeer({ herstelIndex: 9 }).status, 404);
  assert.equal(probeer({ regelId: '__proto__' }).status, 404);
});
