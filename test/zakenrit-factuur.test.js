/* VAN ZAKENRIT NAAR FACTUUR, langs de echte routes: akkoord vragen, rijden, een factuur
   per bedrijf en maand in het bestaande register, en de stand ervan bij de werkgever. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBetaaldRtgTestaccount } = require('./helper');
const lusFixture = require('./lib/lus-fixture');
const PAPIEREN = { kenteken: '2099-01-01', verzekering: '2099-01-01', apk: '2099-01-01', taxivergunning: '2099-01-01', boordcomputer: '2099-01-01' };

let f, lid, taxi, baas, zaak;
const berichten = async t => (await f.ok('/api/supplier/state', {}, t)).state.notifications || [];
const vraag = async () => (await f.ok('/api/mob/vraag', { ritsoort: 'direct', categorie: 'taxi', van: { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' },
  naar: { zaak: 'KIKUNOI' }, stad: 'Ibiza', vervoerder: 'MKKX', namensOrganisatie: 'HOSHI', betaler: 'organisatie' }, lid.token)).opdracht;
async function rijd(ref) {
  await f.ok('/api/supplier/mob/toewijzen', { ref }, taxi);
  for (const status of ['onderweg', 'aangekomen', 'ingestapt', 'rijdt', 'voltooid']) await f.ok('/api/staff/mob/status', { ref, status }, taxi);
}
test.before(async () => {
  f = await lusFixture('zakenrit');
  lid = await f.lid('Nora Vermeer'); maakBetaaldRtgTestaccount(f.map, lid.email);
  taxi = await f.manager('MKKX'); baas = await f.manager('HOSHI');
  zaak = (await f.ok('/api/supplier/state', {}, baas)).state.supplier;
  await f.ok('/api/supplier/mob/voertuig', { categorie: 'taxi', naam: 'Wagen 1', loc: { lat: 38.909, lng: 1.433 }, papieren: PAPIEREN }, taxi);
  const inv = (await f.ok('/api/supplier/staff/invite', { name: 'Nora Vermeer', role: 'staff', func: 'Sales' }, baas)).invite;
  await f.ok('/api/supplier/staff/join', { bedrijf: zaak.name, kassacode: inv.kassacode, login: lid.email, password: 'geheim123', pin: '4321' });
});
test.after(() => f && f.klaar());

test('een rit boven de grens vraagt de leiding om akkoord, en pas daarna hoort de vervoerder het', async () => {
  await f.ok('/api/supplier/mob/beleid', { zet: true, goedkeuringVanaf: 1 }, baas);
  const o = await vraag();
  const b = (await berichten(baas))[0];
  assert.deepEqual([b.title, b.link], ['Rit wacht op uw akkoord', '/apps/zakelijk.html']);
  assert.ok(!(await berichten(taxi)).some(m => m.body.includes(o.ref)), 'nog niets bij de vervoerder');
  await f.ok('/api/supplier/mob/akkoord', { ref: o.ref, akkoord: true }, baas);
  assert.equal((await berichten(taxi)).filter(m => m.body.includes(o.ref)).length, 1);
  await f.ok('/api/mob/annuleer', { ref: o.ref }, lid.token);
  await f.ok('/api/supplier/mob/beleid', { zet: true, goedkeuringVanaf: 0 }, baas);
});

test('een factuur per bedrijf en maand; een tweede druk maakt er geen tweede', async () => {
  const een = await vraag(), twee = await vraag();
  await rijd(een.ref); await rijd(twee.ref);
  assert.equal((await f.post('/api/mob/betaal', { ref: een.ref, centen: een.prijs }, lid.token)).status, 409, 'de medewerker betaalt dit niet');
  assert.equal((await f.post('/api/staff/mob/status', { ref: een.ref, status: 'afgerekend' }, taxi)).status, 409, 'en de chauffeur rekent dit niet af');

  const open = (await f.ok('/api/supplier/mob/rekening', {}, taxi)).open;
  assert.equal(open.length, 1);
  assert.deepEqual([open[0].organisatie, open[0].aantal, open[0].centen], ['HOSHI', 2, een.prijs + twee.prijs]);
  const vraagFactuur = { organisatie: 'HOSHI', maand: open[0].maand };
  const vreemd = await f.post('/api/supplier/mob/rekening/factuur', vraagFactuur, baas);
  assert.equal(vreemd.status, 409, 'een ander bedrijf factureert deze ritten niet: ' + JSON.stringify(vreemd.body));

  const uit = await Promise.all([1, 2].map(() => f.post('/api/supplier/mob/rekening/factuur', vraagFactuur, taxi)));
  assert.deepEqual(uit.map(r => r.status).sort(), [200, 409], JSON.stringify(uit.map(r => r.body.error)));
  const factuur = uit.find(r => r.status === 200).body.factuur;

  const gekocht = await f.ok('/api/supplier/facturen/mijn', {}, baas);
  assert.equal(JSON.stringify(gekocht).split(factuur.nummer).length - 1, 1, 'hij staat bij de werkgever tussen de facturen');
  assert.ok(!JSON.stringify(gekocht).includes(lid.codenaam), 'zonder de codenaam van de reiziger');
  const maand = (await f.ok('/api/supplier/mob/zakelijk', {}, baas)).ritten.filter(r => r.factuur);
  assert.deepEqual(maand.map(r => [r.factuur.nummer, r.factuur.betaald]), [[factuur.nummer, false], [factuur.nummer, false]]);
  assert.equal(Math.round(factuur.totaal * 100), een.prijs + twee.prijs);

  await f.ok('/api/supplier/facturen/betaald', { id: factuur.id, betaald: true }, taxi);
  assert.equal((await f.ok('/api/supplier/mob/zakelijk', {}, baas)).ritten.find(r => r.factuur).factuur.betaald, true, 'afgeboekt in het register is afgeboekt in het overzicht');
  assert.equal((await berichten(baas)).filter(m => m.title === 'Factuur voor uw ritten').length, 1);
});
