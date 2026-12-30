/* RTG ETEN: EEN KLACHT OVER EEN MAALTIJD, van melding tot antwoord, over echte
   routes. De klacht kon alleen open: niets zette haar ooit op afgehandeld.
   Draai los: node --test test/eten-klacht.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./eten-lus-helper');

let o;
test.before(async () => { o = await opzet({ naam: 'klacht' }); });
test.after(async () => { if (o) await o.dicht(); });
const klacht = (body, token) => o.post('/api/supplier/eten/klacht', body, token || o.MGR);

test('klacht, correctie, geld terug en een antwoord dat de gast leest', async () => {
  const lid = await o.lid(), id = await o.bestel(lid, { betalingWijze: 'online' });
  await o.betaalOnline(lid, id);
  const meld = () => o.post('/api/gast/eten/probleem', { zaak: 'KIKUNOI', rekeningId: id, tekst: 'De soep was koud' }, lid);
  assert.equal((await meld()).status, 200); await meld();
  assert.equal((await o.zaakPost()).filter(n => /klacht/.test(n.title)).length, 1, 'de zaak hoort het een keer');
  let order = await o.order(id);
  assert.equal(order.herstel.klacht.tekst, 'De soep was koud');
  assert.equal(order.statussen.incident, 'open');

  assert.equal((await klacht({ rekeningId: id, uitkomst: 'uitleg' })).status, 400);
  assert.equal((await klacht({ rekeningId: id, uitkomst: 'teruggave', antwoord: 'Excuses' })).body.code, 'geen-correctie');
  const corr = await o.post('/api/supplier/horeca/rekening/regel/corrigeer', { rekeningId: id, regelId: order.producten[0].id,
    grond: 'verkeerd-bereid', reden: 'Soep was koud' }, o.MENS);
  assert.equal(corr.status, 200);
  assert.equal((await klacht({ rekeningId: id, uitkomst: 'teruggave', antwoord: 'Excuses' })).body.code, 'geld-niet-terug');
  order = await o.order(id);
  const c = order.herstel.correcties[0], b = order.herstel.betalingen[0];
  assert.ok(c.openCenten > 0);
  const terug = await o.post('/api/supplier/horeca/teruggave', { rekeningId: id, correctieId: c.id, betalingId: b.id, centen: c.openCenten,
    reden: 'Klacht: koude soep', idem: 'k1' }, o.MGR);
  assert.equal(terug.status, 200, JSON.stringify(terug.body).slice(0, 200));

  const dicht = await klacht({ rekeningId: id, uitkomst: 'teruggave', antwoord: 'Excuses, je krijgt de soep terug' }, o.MENS);
  assert.equal(dicht.status, 200, JSON.stringify(dicht.body).slice(0, 200));
  assert.equal((await klacht({ rekeningId: id, uitkomst: 'uitleg', antwoord: 'Iets anders' })).body.herhaald, true);
  const mijn = (await o.mijn(lid, id)).order;
  assert.equal(mijn.herstel.klacht.antwoord, 'Excuses, je krijgt de soep terug');
  assert.equal(mijn.herstel.correcties[0].uitgevoerd, true);
  assert.equal(mijn.statussen.incident, 'geen');
  assert.equal(JSON.stringify(mijn.herstel).includes('door'), false, 'geen medewerkersnaam naar de gast');
  assert.equal((await o.gastPost(lid)).filter(n => /Antwoord op je melding/.test(n.title)).length, 1);
  const wacht = (await o.post('/api/supplier/horeca/verzoeken', {}, o.MGR)).body.verzoeken.filter(v => v.rekeningId === id);
  assert.equal(wacht.length, 0, 'het verzoek hoeft niet nog eens');

  await o.post('/api/gast/eten/probleem', { zaak: 'KIKUNOI', rekeningId: id, tekst: 'Er mist ook iets' }, lid);
  assert.equal((await o.order(id)).statussen.incident, 'open', 'een nieuwe klacht kan altijd');
});

test('een onbeantwoorde klacht blijft in beeld en de zaak hoort er na een dag nog een keer van', async () => {
  const lid = await o.lid(), id = await o.bestel(lid);
  await o.stand(id, 'geaccepteerd'); await o.stand(id, 'in-bereiding'); await o.stand(id, 'klaar'); await o.stand(id, 'overgedragen');
  await o.stand(id, 'onderweg'); await o.stand(id, 'geleverd');
  await o.post('/api/gast/eten/probleem', { zaak: 'KIKUNOI', rekeningId: id, tekst: 'Lekte in de tas' }, lid);
  await o.herstart({ RTG_KLOK: '+2d' });
  assert.ok(await o.order(id), 'een geleverde bestelling met een open klacht verdwijnt niet na middernacht');
  await o.order(id);
  // een voor deze klacht en een voor de nieuwe klacht uit de toets hierboven
  assert.equal((await o.zaakPost()).filter(n => /klacht wacht op antwoord/.test(n.title)).length, 2);
});
