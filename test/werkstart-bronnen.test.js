'use strict';
const test = require('node:test'), assert = require('node:assert/strict');

test('de documentbron vraagt uitdrukkelijk alleen-lezen en maakt geen kluis aan', () => {
  const bronnen = {};
  let gelezen = 0;
  const sctx = { kern: { bestanden: { bestandenLijst(key, opties) {
    assert.equal(key, 'user-42'); assert.deepEqual(opties, { alleenLezen: true });
    ++gelezen; return { items: [], gedeeld: [], office: [] };
  } } }, app: { post() {} }, startBron: (naam, recht, fn) => { bronnen[naam] = fn; } };
  require('../server/bedrijf/aansluiting')(sctx);
  assert.equal(bronnen.documenten({ l: { rtgKey: 'user-42' } }).bestanden, 0);
  assert.equal(gelezen, 1);
});

test('werktafel onderscheidt uitval, ontbrekende bron en echte nul zonder verboden bronnen aan te roepen', () => {
  let route, antwoord, verboden = 0;
  const g = { rechten: ['project', 'geld'], l: { naam: 'Lid' }, w: { code: 'W', naam: 'Werk', leden: {} } };
  const ctx = { app: { post: (pad, fn) => { route = fn; } }, werkPoort: () => g,
    dag: () => '2026-12-08', rollenVan: () => [] };
  require('../server/bedrijf/start')(ctx);
  ctx.startBron('taken', 'project', () => { throw new Error('geheime databasegegevens'); });
  ctx.startBron('agenda', null, () => null);
  ctx.startBron('uitgaven', 'geld', () => ({ wachtOpGoedkeuring: 0 }));
  ctx.startBron('nieuws', 'kennis', () => { ++verboden; return { aantal: 10 }; });
  route({}, { json: d => { antwoord = d; } });
  assert.equal(verboden, 0);
  assert.equal(antwoord.blokken.taken, undefined);
  assert.equal(antwoord.blokken.uitgaven.wachtOpGoedkeuring, 0);
  assert.equal(antwoord.nietGemeten.find(b => b.blok === 'taken').stand, 'onbeschikbaar');
  assert.equal(antwoord.nietGemeten.filter(b => b.blok === 'taken').length, 1);
  assert.equal(antwoord.nietGemeten.find(b => b.blok === 'agenda').stand, 'ontbreekt');
  assert.equal(antwoord.nietGemeten.some(b => ['nieuws', 'waarschuwingen', 'uitgaven'].includes(b.blok)), false);
  assert.doesNotMatch(JSON.stringify(antwoord), /geheime databasegegevens/);
  ctx.startBronnen.find(b => b.naam === 'taken').fn = () => ({ aantal: 0, taken: [] });
  route({}, { json: d => { antwoord = d; } });
  assert.equal(antwoord.blokken.taken.aantal, 0);
  assert.equal(antwoord.nietGemeten.some(b => b.blok === 'taken'), false, 'herstel wordt opnieuw uit de bron bepaald');
});

test('werkruimtebeeld leest geen persoonlijke of ongeclassificeerde bron en behoudt rechtenfilter', () => {
  let route, antwoord, status = 200, persoonlijk = 0, onbekend = 0, verboden = 0;
  const ctx = { app: { post: (pad, fn) => { route = fn; } },
    werkPoort: () => ({ rechten: ['project'], l: { naam: 'Lid' }, w: { code: 'W', leden: {} } }),
    dag: () => '2026-12-08', rollenVan: () => [] };
  require('../server/bedrijf/start')(ctx);
  ctx.startBron('taken', 'project', () => ({ aantal: 2 }), 'werkruimte');
  ctx.startBron('agenda', null, () => { persoonlijk++; return { geheim: 'privé' }; }, 'persoonlijk');
  ctx.startBron('nieuw', null, () => { onbekend++; return { geheim: 'onbekend' }; });
  ctx.startBron('geld', 'geld', () => { verboden++; return { bedrag: 50 }; }, 'werkruimte');
  const res = { json: d => { antwoord = d; }, status: n => { status = n; return res; } };
  route({ body: { beeld: 'werkruimte' } }, res);
  assert.equal(antwoord.beeld, 'werkruimte');
  assert.deepEqual(antwoord.blokken.taken, { aantal: 2 });
  assert.deepEqual(antwoord.bronContext, { taken: 'werkruimte', waarschuwingen: 'werkruimte' });
  assert.equal(antwoord.nietGemeten.length, 1);
  assert.equal(antwoord.nietGemeten[0].stand, 'ongeclassificeerd');
  assert.equal(persoonlijk + onbekend + verboden, 0, 'grens staat vóór iedere bronaanroep');
  assert.doesNotMatch(JSON.stringify(antwoord), /privé|geheim|bedrag/);
  route({ body: { beeld: 'persoonlijk' } }, res);
  assert.equal(persoonlijk, 1); assert.equal(onbekend, 1); assert.equal(verboden, 0);
  assert.equal(antwoord.bronContext.agenda, 'persoonlijk');
  route({ body: { beeld: 'alles' } }, res);
  assert.equal(status, 400);
  assert.equal(persoonlijk, 1, 'ongeldige selectie leest niets');
  assert.throws(() => ctx.startBron('fout', null, () => null, 'willekeurig'), /broncontext/);
});
