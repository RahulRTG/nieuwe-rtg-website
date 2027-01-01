/* RTG ETEN: DE LUS ROND EEN BESTELLING, heen en terug, over echte routes.

   Tot 30 december 2026 kwam een bestelling met betalen bij ontvangst stil
   binnen, kon de zaak haar niet weigeren en de gast haar niet annuleren, bleef
   het keukenslot bezet en ging een online betaalde maaltijd niet van de
   voorraad. Draai los: node --test test/eten-lus.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./eten-lus-helper');

let o;
test.before(async () => { o = await opzet({ naam: 'stop' }); });
test.after(async () => { if (o) await o.dicht(); });
const titels = l => l.map(x => x.title + ' | ' + x.body);

test('betalen bij ontvangst: de zaak krijgt een melding, en elke stap geeft de gast er een', async () => {
  const lid = await o.lid();
  const id = await o.bestel(lid, { tijd: '18:00' });
  assert.ok(titels(await o.zaakPost()).some(t => /RTG Eten: nieuwe bestelling \| Bezorging om 18:00/.test(t)), 'de zaak hoort van de bestelling');
  for (const s of ['geaccepteerd', 'geaccepteerd', 'in-bereiding']) assert.equal((await o.stand(id, s)).status, 200);
  const post = titels(await o.gastPost(lid));
  assert.equal(post.filter(t => /Bestelling aangenomen/.test(t)).length, 1, 'een dubbele tik geeft geen tweede melding: ' + post);
  assert.equal(post.filter(t => /In de keuken/.test(t)).length, 1);
  const laat = await o.post('/api/gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: id }, lid);
  assert.equal(laat.status, 409); assert.equal(laat.body.code, 'keuken-begonnen');
  assert.equal((await o.mijn(lid, id)).order.acties.annuleren, false, 'de knop verdwijnt zodra de keuken begint');
});

test('de gast annuleert een online betaalde bestelling: geld, slot en voorraad komen een keer terug', async () => {
  const lid = await o.lid(), slot0 = await o.slot('19:00'), rijst0 = await o.voorraad();
  const id = await o.bestel(lid, { tijd: '19:00', betalingWijze: 'online' });
  assert.ok(await o.slot('19:00') > slot0, 'het slot is bezet');
  assert.equal(await o.voorraad(), rijst0, 'onbetaald gaat er niets van de voorraad');
  await o.betaalOnline(lid, id);
  assert.equal(await o.voorraad(), rijst0 - 2, 'online betaald gaat een keer van de voorraad');
  assert.equal((await o.mijn(lid, id)).order.acties.annuleren, true);

  const ander = await o.lid();
  assert.equal((await o.post('/api/gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: id }, ander)).status, 404);
  const tik = () => o.post('/api/gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: id }, lid);
  const [a, b] = await Promise.all([tik(), tik()]);
  const c = await tik();
  assert.ok(a.status === 200 || b.status === 200, JSON.stringify([a.body, b.body]));
  assert.equal(c.status, 200); assert.equal(c.body.herhaald, true);

  const rek = await o.rek(id);
  assert.equal(rek.status, 'geannuleerd');
  assert.equal(rek.terugbetalingen.length, 1, 'een teruggave');
  assert.equal(rek.terugbetalingen[0].stand, 'uitgevoerd');
  assert.equal(rek.terugbetalingen[0].centen, rek.betalingen[0].centen, 'het hele bedrag');
  assert.equal(rek.openstaand, 0);
  assert.equal(await o.slot('19:00'), slot0, 'het slot is precies een keer vrij');
  assert.equal(await o.voorraad(), rijst0, 'de voorraad is precies een keer terug');
  const order = (await o.mijn(lid, id)).order;
  assert.equal(order.fase, 'geannuleerd'); assert.equal(order.betaling.status, 'terugbetaald');
  assert.equal(order.gestopt.terugCenten, rek.betalingen[0].centen);
  assert.ok(titels(await o.zaakPost()).some(t => /bestelling geannuleerd/.test(t)), 'de zaak hoort het');
  assert.equal((await o.stand(id, 'geaccepteerd')).status, 409, 'een gestopte bestelling loopt niet verder');
  assert.notEqual(await o.bestel(lid), id, 'daarna begint een nieuwe bestelling op een nieuwe rekening');
});

test('de zaak weigert: met reden, betaald alleen door de manager, en het geld gaat echt terug', async () => {
  const lid = await o.lid();
  const id = await o.bestel(lid, { betalingWijze: 'online' });
  await o.betaalOnline(lid, id);
  assert.equal((await o.post('/api/supplier/eten/weiger', { rekeningId: id }, o.MGR)).status, 400);
  assert.equal((await o.post('/api/supplier/eten/weiger', { rekeningId: id, reden: 'De vis is op' }, o.MENS)).status, 403);
  const r = await o.post('/api/supplier/eten/weiger', { rekeningId: id, reden: 'De vis is op' }, o.MGR);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  assert.equal(r.body.order.fase, 'geannuleerd');
  const nog = await o.post('/api/supplier/eten/weiger', { rekeningId: id, reden: 'De vis is op' }, o.MGR);
  assert.equal(nog.body.herhaald, true);
  const rek = await o.rek(id);
  assert.equal(rek.terugbetalingen.filter(t => t.stand === 'uitgevoerd').length, 1);
  const post = titels(await o.gastPost(lid)).filter(t => /gaat niet door/.test(t));
  assert.equal(post.length, 1); assert.match(post[0], /De vis is op\. € \d+,\d\d is terugbetaald/);
});

test('onbetaald weigert ook een medewerker, en een aangenomen bestelling mag de gast nog annuleren', async () => {
  const a = await o.lid(), idA = await o.bestel(a);
  assert.equal((await o.post('/api/supplier/eten/weiger', { rekeningId: idA, reden: 'Keuken vol' }, o.MENS)).status, 200);
  const b = await o.lid(), idB = await o.bestel(b, { kanaal: 'afhaal', tijd: '18:00' });
  assert.equal((await o.stand(idB, 'geaccepteerd')).status, 200);
  assert.equal((await o.post('/api/gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: idB }, b)).status, 200);
});

test('de kassa boekt de voorraad niet nog eens, en betaald aan de zaak kan de gast niet zelf terughalen', async () => {
  const lid = await o.lid(), id = await o.bestel(lid), rijst0 = await o.voorraad();
  assert.equal((await o.post('/api/supplier/horeca/betaal', { rekeningId: id, wijze: 'contant' }, o.MGR)).status, 200);
  assert.equal(await o.voorraad(), rijst0 - 2);
  const r = await o.post('/api/gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: id }, lid);
  assert.equal(r.body.code, 'bij-zaak-betaald');
});

test('geen antwoord: onbetaald vervalt, online betaald laat de gast kiezen', async () => {
  const a = await o.lid(), idA = await o.bestel(a, { kanaal: 'afhaal' });
  const b = await o.lid(), idB = await o.bestel(b, { kanaal: 'afhaal', betalingWijze: 'online' });
  await o.betaalOnline(b, idB);
  await o.herstart({ RTG_KLOK: '+4u' });
  // de uurronde sluit haar, ook als niemand een scherm opent
  let vervallen = [];
  for (let i = 0; i < 50 && !vervallen.length; i++) {
    vervallen = titels(await o.gastPost(a)).filter(t => /Bestelling vervallen/.test(t));
    if (!vervallen.length) await new Promise(r => setTimeout(r, 100));
  }
  assert.equal(vervallen.length, 1, 'gemeld voordat iemand keek');
  const mA = await o.mijn(a, idA);
  assert.equal(mA.order.fase, 'geannuleerd'); assert.equal(mA.order.gestopt.door, 'verlopen');
  const mB = await o.mijn(b, idB);
  assert.equal(mB.order.fase, 'ontvangen', 'over betaald geld beslist geen termijn');
  assert.equal(mB.order.wachtOpZaak, true);
  await o.mijn(b, idB);
  assert.equal(titels(await o.gastPost(b)).filter(t => /Nog geen antwoord/.test(t)).length, 1, 'een keer gemeld');
  assert.equal((await o.post('/api/gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: idB }, b)).status, 200);
  assert.equal((await o.mijn(b, idB)).order.betaling.status, 'terugbetaald');
});

test('commissie: een bezorgde en betaalde bestelling telt, zonder bezorgkosten en fooi; de gast ziet er niets van', async () => {
  await o.herstart({}); // de klok weer op vandaag
  const office = (await o.post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  const ok = async (...a) => { const r = await o.post(...a); assert.equal(r.status, 200, a[0] + JSON.stringify(r.body).slice(0, 200)); return r.body; };
  const lid = await o.lid('Commissiegast'), voor = await o.bestel(lid); // van voor de afspraak
  await ok('/api/office/commercie/zaakabonnement/zet', { code: 'KIKUNOI', pas: 'gratis' }, office);
  const { versie } = await ok('/api/supplier/verkoopafspraak', {}, o.MGR);
  await ok('/api/supplier/verkoopafspraak/aanvaard', { versie, land: 'NL', akkoord: true }, o.MGR);
  const ander = await o.lid('Tweede gast'), id = await o.bestel(ander, { fooiCenten: 250 });
  const rijen = async () => { await ok('/api/office/commercie/ronde', {}, office); return (await ok('/api/supplier/verkoopafspraak', {}, o.MGR)).maand.rijen; };
  await o.betaalOnline(ander, id); await o.betaalOnline(lid, voor);
  for (const s of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg']) assert.equal((await o.stand(id, s)).status, 200, s);
  assert.deepEqual(await rijen(), [], 'nog niet bezorgd');
  assert.equal((await o.stand(id, 'geleverd')).status, 200);
  const r = (await rijen())[0];
  assert.deepEqual([r.ref, r.soort, r.pct, r.verkoopCenten], ['ETEN-' + id, 'bestelling', 15, o.item.centen * 2]);
  assert.equal((await rijen()).length, 1);
  assert.doesNotMatch(JSON.stringify([await o.mijn(ander, id), await o.rek(id)]), /ommissie|koperPas/);
});
