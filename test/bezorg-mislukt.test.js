/* NIEMAND THUIS, EN EEN RIT TERUGGEVEN, over echte routes: de bezorgdienst van
   de zaak en RTG Eten. Een mislukte levering had geen stand en geen vervolg.
   Draai los: node --test test/bezorg-mislukt.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./eten-lus-helper');

let o;
test.before(async () => {
  o = await opzet({ naam: 'mislukt' });
  await o.post('/api/supplier/bezorg/product', { name: 'Paella', price: 24 }, o.MGR);
  await o.post('/api/supplier/bezorg/instellingen', { aan: true, ophalen: true, bezorgen: true }, o.MGR);
});
test.after(async () => { if (o) await o.dicht(); });
const bz = (pad, ref, meer, token) => o.post(pad.startsWith('/') ? pad : '/api/supplier/bezorg/' + pad, Object.assign({ ref }, meer), token || o.MENS);
const volg = async (lid, ref) => (await o.post('/api/bezorg/volg', { ref }, lid)).body;
const aantal = (lijst, re) => lijst.filter(n => re.test(n.title + ' ' + n.body)).length;

async function levering(lid) {
  const p = (await o.post('/api/bezorg/partners', {}, lid)).body.partners.find(x => x.code === 'KIKUNOI').producten[0];
  const b = await o.post('/api/bezorg/bestel', { supplierCode: 'KIKUNOI', levering: 'bezorgen', adres: 'Mar 12', lat: 38.9, lng: 1.42, items: [{ id: p.id, qty: 1 }] }, lid);
  assert.equal(b.status, 200, JSON.stringify(b.body).slice(0, 200));
  const ref = b.body.order.ref;
  assert.equal((await o.post('/api/order/pay', { ref }, lid)).status, 200);
  await bz('inpak', ref, { bon: ref, tas: 'tas 1', items: [p.id] });
  return ref;
}
const andereZaak = async () => {
  const wie = (await o.post('/api/supplier/roster', { code: 'HOSHI' })).body.staff.find(x => x.role === 'manager');
  return (await o.post('/api/supplier/login', { code: 'HOSHI', staffId: wie.id, pin: '1234' })).body.token;
};
async function rijd(ref) {
  assert.equal((await bz('neem', ref)).status, 200);
  assert.equal((await bz('pakcheck', ref)).status, 200);
  assert.equal((await bz('status', ref, { status: 'onderweg' })).status, 200);
}

test('een aangenomen rit gaat terug zolang hij niet weg is, en is dan weer vrij', async () => {
  const lid = await o.lid(), ref = await levering(lid);
  await bz('neem', ref); await bz('pakcheck', ref);
  assert.equal((await bz('/api/supplier/bezorg/teruggeef', ref)).body.ok, true);
  assert.equal((await bz('/api/supplier/bezorg/teruggeef', ref)).body.herhaald, true);
  assert.equal(aantal(await o.zaakPost(), new RegExp(ref + ' heeft weer een bezorger nodig')), 1);
  let order = (await volg(lid, ref)).order;
  assert.equal(order.bezorger, undefined); assert.ok(order.inpak, 'de tas blijft ingepakt');
  assert.equal((await bz('neem', ref, null, o.MGR)).status, 200, 'een ander kan hem nemen');
  assert.equal((await bz('/api/supplier/bezorg/teruggeef', ref)).status, 403, 'andermans rit geef je niet terug');
  await bz('pakcheck', ref, null, o.MGR); await bz('status', ref, { status: 'onderweg' }, o.MGR);
  assert.equal((await bz('/api/supplier/bezorg/teruggeef', ref, null, o.MGR)).body.code, 'al-vertrokken');
});

test('niemand thuis: opnieuw bezorgen loopt door tot bezorgd', async () => {
  const lid = await o.lid(), ref = await levering(lid);
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis', ref)).status, 409, 'niet voor vertrek');
  await rijd(ref);
  const vreemd = await andereZaak();
  for (const pad of ['/api/supplier/bezorg/niet-thuis', '/api/supplier/bezorg/niet-thuis/besluit', '/api/supplier/bezorg/teruggeef'])
    assert.equal((await bz(pad, ref, { besluit: 'opnieuw' }, vreemd)).status, 404, pad + ': niet van deze zaak');
  assert.equal((await volg(lid, ref)).order.status, 'onderweg');
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis', ref, { notitie: 'Bel deed het niet' })).body.status, 'niet thuis');
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis', ref)).body.herhaald, true);
  assert.equal(aantal(await o.gastPost(lid), /deed niemand open/), 1);
  assert.equal((await bz('status', ref, { status: 'bezorgd' })).body.code, 'besluit-nodig');
  assert.match(JSON.stringify(await volg(lid, ref)), /deed niemand open/);
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis/besluit', ref, { besluit: 'opnieuw' })).body.status, 'klaar');
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis/besluit', ref, { besluit: 'opnieuw' })).body.herhaald, true);
  assert.equal(aantal(await o.gastPost(lid), /opnieuw bezorgd/), 1);
  await rijd(ref);
  assert.equal((await bz('status', ref, { status: 'bezorgd' })).status, 200);
});

test('niemand thuis: terug naar de zaak, met geld terug of met een reden waarom niet', async () => {
  const lid = await o.lid(), a = await levering(lid), b = await levering(lid);
  for (const ref of [a, b]) { await rijd(ref); await bz('/api/supplier/bezorg/niet-thuis', ref); }
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis/besluit', a, { besluit: 'retour', reden: 'x' })).status, 403, 'een medewerker houdt geen geld in');
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis/besluit', a, { besluit: 'retour' }, o.MGR)).status, 400, 'niet zonder reden');
  assert.equal((await bz('/api/supplier/bezorg/niet-thuis/besluit', a, { besluit: 'retour', reden: 'Drie keer gebeld' }, o.MGR)).body.status, 'retour');
  assert.equal(aantal(await o.gastPost(lid), /geen geld terug: Drie keer gebeld/), 1);
  assert.equal((await volg(lid, a)).order.geo, null, 'het bezorgpunt gaat weg');
  assert.equal((await o.post('/api/supplier/refund', { ref: b }, o.MGR)).status, 200);
  const order = (await volg(lid, b)).order;
  assert.equal(order.status, 'terugbetaald'); assert.equal(order.refunded, true);
  const over = (await bz('overzicht')).body.lopend.map(x => x.ref);
  assert.ok(!over.includes(a) && !over.includes(b), 'beide zijn afgerond');
});

test('het afleverbewijs "niet thuis" zet de levering in dezelfde stand', async () => {
  const lid = await o.lid(), ref = await levering(lid);
  const bewijs = () => o.post('/api/supplier/horeca/bezorg/afgeleverd', { ritId: ref, hoe: 'niet thuis' }, o.MENS);
  assert.equal((await bewijs()).status, 409, 'nog niet onderweg');
  await rijd(ref);
  assert.equal((await bewijs()).status, 200);
  assert.equal((await volg(lid, ref)).order.status, 'niet thuis');
});

test('RTG Eten: niemand thuis, opnieuw, en daarna geld terug', async () => {
  const lid = await o.lid(), id = await o.bestel(lid, { betalingWijze: 'online' });
  await o.betaalOnline(lid, id);
  const eten = (pad, meer, token) => o.post('/api/supplier/eten/' + pad, Object.assign({ rekeningId: id }, meer), token || o.MGR);
  assert.equal((await eten('niet-thuis')).status, 409);
  for (const s of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg']) assert.equal((await o.stand(id, s)).status, 200, s);
  assert.equal((await eten('niet-thuis', null, o.MENS)).status, 200);
  assert.equal((await eten('niet-thuis')).body.herhaald, true);
  assert.equal((await o.mijn(lid, id)).order.fase, 'niet-thuis');
  assert.equal((await eten('niet-thuis/besluit', { besluit: 'opnieuw' })).status, 200);
  assert.equal((await eten('niet-thuis/besluit', { besluit: 'geld-terug' })).body.herhaald, true, 'een tweede besluit doet niets');
  assert.equal((await o.stand(id, 'onderweg')).status, 200);
  assert.equal((await eten('niet-thuis')).status, 200);
  assert.equal((await eten('niet-thuis/besluit', { besluit: 'geld-terug' }, o.MENS)).status, 403);
  assert.equal((await eten('niet-thuis/besluit', { besluit: 'geen-geld' })).status, 400);
  const v = await o.voorraad();
  assert.equal((await eten('niet-thuis/besluit', { besluit: 'geld-terug' })).status, 200);
  assert.equal((await eten('niet-thuis/besluit', { besluit: 'geld-terug' })).body.herhaald, true);
  const rek = await o.rek(id), terug = (rek.terugbetalingen || []).reduce((n, t) => n + t.centen, 0);
  assert.equal(rek.status, 'geannuleerd');
  assert.equal(terug, rek.betalingen.reduce((n, x) => n + x.centen, 0), 'precies een keer alles terug');
  assert.equal(await o.voorraad(), v, 'gekookt eten komt niet terug in de voorraad');
  assert.equal(aantal(await o.gastPost(lid), /deed niemand open/), 2);
});

test('RTG Eten: geen geld terug kan alleen met een reden die de gast leest', async () => {
  const lid = await o.lid(), id = await o.bestel(lid, { betalingWijze: 'online' });
  await o.betaalOnline(lid, id);
  for (const s of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg']) await o.stand(id, s);
  await o.post('/api/supplier/eten/niet-thuis', { rekeningId: id }, o.MGR);
  await o.post('/api/supplier/eten/niet-thuis/besluit', { rekeningId: id, besluit: 'geen-geld', reden: 'Twee keer langs geweest' }, o.MGR);
  const order = (await o.mijn(lid, id)).order;
  assert.equal(order.fase, 'retour');
  assert.equal(order.nietThuis[0].reden, 'Twee keer langs geweest');
  assert.equal((await o.stand(id, 'onderweg')).status, 409, 'klaar is klaar');
});

test('een besluit dat uitblijft: de zaak hoort het na een dag nog een keer', async () => {
  const lid = await o.lid(), ref = await levering(lid);
  await rijd(ref); await bz('/api/supplier/bezorg/niet-thuis', ref);
  await o.herstart({ RTG_KLOK: '+2d' });
  await bz('overzicht', ref); await bz('overzicht', ref);
  assert.equal(aantal(await o.zaakPost(), new RegExp('wacht op uw besluit.*' + ref)), 1);
});
