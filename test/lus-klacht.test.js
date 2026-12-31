/* DE KLACHTLUS, langs de echte routes: een klacht bij een eigen bestelling of rit,
   een mens die beslist met uitleg, bericht bij elke stap, een keer bezwaar dat een
   ANDERE medewerker beoordeelt, en wat er overblijft als het lid zijn account wist. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBetaaldRtgTestaccount } = require('./helper');
const lusFixture = require('./lib/lus-fixture');

let f, lid, ander, order, rit;
test.before(async () => {
  f = await lusFixture('klacht');
  lid = await f.lid('Klacht Lid'); ander = await f.lid('Ander Lid');
  maakBetaaldRtgTestaccount(f.map, lid.email); // RTG Vervoer hoort bij een pas
  const { menu } = await f.ok('/api/supplier/menu/get', { code: 'KIKUNOI' }, lid.token);
  order = (await f.ok('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: menu.find(x => !x.uitverkocht && x.station !== 'bar').id, qty: 1 }], naarKassa: true }, lid.token)).order;
  rit = (await f.ok('/api/mob/vraag', { ritsoort: 'direct', categorie: 'taxi',
    van: { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' }, naar: { zaak: 'KIKUNOI' }, stad: 'Ibiza' }, lid.token)).opdracht;
});
test.after(() => f && f.klaar());

const berichten = async () => (await f.ok('/api/notifications', {}, lid.token)).notifications.filter(n => n.title === 'Uw klacht');
const rij = async t => (await f.ok('/api/office/service/klachten', {}, t)).klachten;
const zet = (id, status, uitleg, t) => f.post('/api/office/balie/klacht/status', { klachtId: id, status, uitleg }, t);

test('van klacht tot tweede blik, en niemand hoeft ernaar te vragen', async () => {
  const klacht = { soort: 'order', ref: order.ref, tekst: 'De soep was koud en niemand kwam kijken.' };
  assert.equal((await f.post('/api/service/klacht', { ...klacht, tekst: 'x' }, lid.token)).status, 400);
  // ZAKT OP: eigenHandeling die niet naar de sessie kijkt
  assert.equal((await f.post('/api/service/klacht', klacht, ander.token)).status, 404, 'over de bestelling van een ander klaag je niet');
  assert.equal((await f.post('/api/service/klacht', klacht)).status, 401);

  const een = (await f.ok('/api/service/klacht', klacht, lid.token)).klacht;
  const nogEens = await f.ok('/api/service/klacht', klacht, lid.token);
  assert.equal(nogEens.klacht.id, een.id, 'een dubbele tik is dezelfde klacht');
  assert.ok(nogEens.let);
  assert.equal((await berichten()).length, 1);
  assert.equal((await f.ok('/api/service/mijn', {}, lid.token)).zaken.filter(z => z.soort === 'klacht').length, 1, 'met een hulpvraag eromheen');

  let r = await rij(f.een);
  assert.equal(r.filter(k => k.id === een.id).length, 1, 'de balie ziet hem zonder het lid op te zoeken');
  assert.equal(r[0].codenaam, lid.codenaam);
  assert.ok(!JSON.stringify(r).includes('Klacht Lid') && !JSON.stringify(r).includes(lid.email), 'alleen de codenaam');
  assert.equal((await f.post('/api/office/service/klachten', {}, lid.token)).status, 401);
  assert.equal((await f.post('/api/service/klacht/bezwaar', { id: een.id, tekst: 'Oneens met alles hier.' }, lid.token)).status, 409, 'zonder besluit geen bezwaar');

  assert.equal((await zet(een.id, 'in behandeling', '', f.een)).status, 200);
  assert.equal((await zet(een.id, 'in behandeling', '', f.een)).status, 200);
  assert.equal((await berichten()).length, 2, 'dezelfde stand nog eens is geen tweede bericht');
  assert.equal((await zet(een.id, 'gesloten', '', f.een)).status, 400, 'een besluit zonder uitleg bestaat niet');
  assert.equal((await zet(een.id, 'gesloten', 'De keuken meldt dat de soep warm was.', f.een)).status, 200);
  let b = await berichten();
  assert.equal(b.length, 3);
  assert.match(b[0].body, /de soep warm was/);
  assert.equal(b[0].link, '/apps/mijnmall.html?klacht=' + een.id + '#bestellingen');

  let mijn = (await f.ok('/api/service/klachten', {}, lid.token)).klachten;
  assert.deepEqual([mijn.length, mijn[0].status, mijn[0].magBezwaar], [1, 'gesloten', true]);
  assert.equal(JSON.stringify(mijn).includes('door'), false, 'wie besliste staat er niet bij');
  assert.equal((await f.post('/api/service/klacht/bezwaar', { id: een.id, tekst: 'Dit is niet mijn klacht.' }, ander.token)).status, 404);
  const bezwaar = { id: een.id, tekst: 'Er staat een foto bij de zaak zelf.' };
  assert.equal((await f.post('/api/service/klacht/bezwaar', bezwaar, lid.token)).status, 200);
  assert.equal((await f.post('/api/service/klacht/bezwaar', bezwaar, lid.token)).status, 409, 'een keer');

  assert.equal((await rij(f.een)).find(k => k.id === een.id).nietVoorU, true);
  const hier = (await rij(f.twee)).find(k => k.id === een.id);
  assert.deepEqual([hier.nietVoorU, hier.bezwaar.eersteUitleg], [false, 'De keuken meldt dat de soep warm was.']);
  // ZAKT OP: magStand die alleen naar de zetel kijkt
  assert.equal((await zet(een.id, 'gesloten', 'Ik blijf bij mijn besluit.', f.een)).status, 403, 'wie het eerst besliste, niet');
  assert.equal((await zet(een.id, 'opgelost', 'U heeft gelijk. De zaak betaalt het terug.', f.twee)).status, 200);
  b = await berichten();
  assert.match(b[0].body, /Een andere medewerker heeft opnieuw gekeken.*U heeft gelijk/);
  mijn = (await f.ok('/api/service/klachten', {}, lid.token)).klachten[0];
  assert.deepEqual([mijn.status, mijn.magBezwaar], ['opgelost', false], 'daarna is het klaar');
  assert.ok(!(await rij(f.twee)).some(k => k.id === een.id));
  assert.deepEqual(await rij(f.twee), await rij(f.twee), 'lezen verandert niets');
});

test('een rit kan ook, en wissen neemt de woorden en de boeking mee', async () => {
  const k = (await f.ok('/api/service/klacht', { soort: 'rit', ref: rit.ref, tekst: 'De chauffeur kwam nooit opdagen.' }, lid.token)).klacht;
  assert.match(k.over.titel, /^uw rit naar /);
  assert.equal((await zet(k.id, 'gesloten', 'Voor ' + lid.codenaam + ' is er gebeld.', f.een)).status, 200);
  await f.ok('/api/service/klacht/bezwaar', { id: k.id, tekst: 'Er heeft niemand gebeld hoor.' }, lid.token);
  const uit = await f.ok('/api/privacy/export', {}, lid.token);
  // ZAKT OP: eigenuitvoer zonder klachten
  assert.equal(uit.eigenAantekeningen.klachten.length, 2, 'uw klachten staan in uw gegevens');
  assert.ok(JSON.stringify(uit.eigenAantekeningen.klachten).includes('niemand gebeld'));

  assert.equal((await f.post('/api/privacy/delete', {}, lid.token)).status, 200);
  const over = JSON.stringify(await rij(f.twee));
  assert.ok(over.includes(k.id), 'het spoor van de balie blijft');
  for (const w of ['nooit opdagen', 'niemand gebeld', rit.ref, lid.codenaam, 'uw rit naar']) assert.ok(!over.includes(w), w + ' is weg');
  assert.equal((await zet(k.id, 'opgelost', 'Het account is gewist.', f.twee)).status, 200, 'en de balie kan hem gewoon afsluiten');
});
