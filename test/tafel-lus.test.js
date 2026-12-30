/* DE TAFEL VAN AANVRAAG TOT EINDE, over echte routes: de zaak zegt af, biedt een
   andere tijd, antwoordt niet, of ziet niemand komen; en vol is vol, ook als de
   tijden elkaar alleen maar overlappen.
   Draai los: node --test test/tafel-lus.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./eten-lus-helper');
const cap = require('../server/kern/reservering/capaciteit');

let o;
test.before(async () => { o = await opzet({ naam: 'tafel' }); });
test.after(async () => { if (o) await o.dicht(); });
const dag = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const zaak = (pad, body, token) => o.post('/api/supplier/reservering/' + pad, body, token || o.MGR);
const mijn = async (lid, id) => (await o.post('/api/reserveringen/mijn', {}, lid)).body.reserveringen.find(r => r.id === id);
const hoort = async (lid, re) => (await o.gastPost(lid)).filter(n => re.test(n.body)).length;
const annuleer = (body, token) => o.post('/api/supplier/reservering/annuleer', body, token || o.MGR);
async function vraag(lid, datum, tijd, personen) {
  const r = await o.post('/api/reserveer', { supplierCode: 'KIKUNOI', datum, tijd, personen: personen || 2 }, lid);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  return r.body.reservering.id;
}
const andereZaak = async () => {
  const wie = (await o.post('/api/supplier/roster', { code: 'HOSHI' })).body.staff.find(x => x.role === 'manager');
  return (await o.post('/api/supplier/login', { code: 'HOSHI', staffId: wie.id, pin: '1234' })).body.token;
};
const lid = async () => { const t = await o.lid(); await require('./helper').keurLidGoed(o.base, t, (await o.post('/api/state', {}, t)).body.state.user.codename); return t; };

test('capaciteit: twee uur bezet, het drukste punt telt, en wie weg is niet', () => {
  const z = { code: 'Z', tables: [{ seats: 4 }] }, d = dag(5);
  const r = (tijd, personen, meer) => Object.assign({ supplierCode: 'Z', datum: d, tijd, personen, status: 'bevestigd' }, meer);
  assert.equal(cap.past(z, [r('19:00', 4)], d, '19:30', 1), false, 'half uur later zit de zaak nog vol');
  assert.equal(cap.past(z, [r('19:00', 4)], d, '17:30', 1), false, 'en wie eerder komt, zit er dan nog');
  assert.equal(cap.past(z, [r('19:00', 4)], d, '21:00', 4), true, 'na twee uur is de tafel vrij');
  assert.equal(cap.past(z, [r('18:00', 2), r('20:30', 2)], d, '19:15', 2), true, 'twee die elkaar niet raken tellen niet op');
  assert.equal(cap.past(z, [r('18:30', 2), r('19:30', 2)], d, '19:00', 1), false, 'twee die elkaar wel raken wel');
  for (const status of ['geannuleerd', 'geweigerd', 'verlopen', 'no-show', 'afgerond']) assert.equal(cap.bezet([r('19:00', 4, { status })], 'Z', d, '19:00'), 0, status);
});

test('de termijn: 48 uur, nooit later dan een uur vooraf, en minstens een half uur', () => {
  const na = (at, datum, tijd) => cap.antwoordTot({ at, datum, tijd });
  assert.equal(na('2026-07-01T10:00:00.000Z', '2026-07-20', '20:00'), '2026-07-03T10:00:00.000Z');
  assert.equal(na('2026-07-01T10:00:00.000Z', '2026-07-01', '20:00'), '2026-07-01T17:00:00.000Z', '19:00 in Amsterdam');
  assert.equal(na('2026-07-01T17:20:00.000Z', '2026-07-01', '20:00'), '2026-07-01T17:50:00.000Z');
  assert.equal(na('2026-07-01T17:50:00.000Z', '2026-07-01', '20:00'), '2026-07-01T18:00:00.000Z', 'niet na de tafel zelf');
});

test('de zaak annuleert een bevestigde tafel met een reden; de gast hoort het een keer', async () => {
  const l = await lid(), d = dag(6), id = await vraag(l, d, '19:00');
  assert.equal((await annuleer({ id, reden: 'x' })).status, 409, 'een aanvraag weiger je, die annuleer je niet');
  await zaak('beslis', { id, action: 'bevestig' });
  assert.equal((await annuleer({ id })).status, 400, 'niet zonder reden');
  assert.equal((await annuleer({ id, reden: 'De keuken ligt stil' }, await andereZaak())).status, 404, 'een andere zaak zegt hem niet af');
  assert.equal((await annuleer({ id, reden: 'De keuken ligt stil' }, o.MENS)).status, 200);
  await annuleer({ id, reden: 'De keuken ligt stil' }, o.MENS); await annuleer({ id, reden: 'Iets anders' });
  const r = await mijn(l, id);
  assert.deepEqual([r.status, r.geannuleerdDoor, r.annuleerReden, r.annuleerBoeteCenten], ['geannuleerd', 'zaak', 'De keuken ligt stil', undefined]);
  assert.equal(await hoort(l, /gaat niet door: De keuken ligt stil/), 1);
  assert.equal(await vraag(l, d, '19:00') !== id, true, 'de plaatsen zijn weer vrij');
});

test('een andere tijd: het voorstel staat bij de zaak, de gast zegt ja, en de zaak hoort het', async () => {
  const l = await lid(), id = await vraag(l, dag(7), '19:00');
  assert.equal((await zaak('tegenvoorstel', { id, tijd: '21:15', geldigMin: 60 })).status, 200);
  const bord = (await o.post('/api/supplier/state', {}, o.MGR)).body.state.reserveringen.find(r => r.id === id);
  assert.equal(bord && bord.status, 'tegenvoorstel', 'het verdwijnt niet van het bord');
  assert.equal((await o.post('/api/reservering/tegenvoorstel', { id, akkoord: true }, l)).status, 200);
  const r = await mijn(l, id);
  assert.deepEqual([r.status, r.tijd], ['bevestigd', '21:15']);
});

test('no-show: de gast hoort het zonder kosten, en de zaak kan het herstellen', async () => {
  const l = await lid(), id = await vraag(l, require('../server/kern/tijdzone').datumIn(), '23:59');
  await zaak('beslis', { id, action: 'bevestig' });
  assert.equal((await zaak('komst', { id, actie: 'no-show' })).status, 200);
  assert.equal((await zaak('komst', { id, actie: 'no-show' })).status, 409);
  assert.equal(await hoort(l, /niet bent gekomen/), 1);
  assert.equal((await mijn(l, id)).annuleerBoeteCenten, undefined);
  assert.equal((await zaak('komst', { id, actie: 'aangekomen' })).status, 200);
  assert.equal((await mijn(l, id)).status, 'aangekomen');
});

test('niemand antwoordt: de aanvraag verloopt, de plaatsen zijn vrij en beide kanten horen het een keer', async () => {
  const l = await lid(), d = dag(9), id = await vraag(l, d, '19:00');
  const v = await vraag(l, dag(10), '19:00');
  await zaak('tegenvoorstel', { id: v, tijd: '20:00', geldigMin: 60 });
  await o.herstart({ RTG_KLOK: '+50u' });
  assert.equal((await zaak('beslis', { id, action: 'bevestig' })).status, 409, 'te laat is te laat');
  assert.equal((await mijn(l, id)).status, 'verlopen');
  await mijn(l, id);
  assert.equal(await hoort(l, /niet op tijd geantwoord/), 1);
  assert.equal(await hoort(l, /voorstel voor .* is verlopen/), 1);
  assert.equal((await o.zaakPost()).filter(n => n.title === 'Aanvraag verlopen').length, 1);
  assert.equal((await o.post('/api/reserveer', { supplierCode: 'KIKUNOI', datum: d, tijd: '19:00', personen: 2 }, l)).status, 200, 'opnieuw vragen kan');
});

test('hangt er een Vonk-match aan, dan gaat die op "geen tafel" en horen beiden het', () => {
  const post = [], stil = () => {}, m = { id: 'm1', a: 'a', b: 'b', status: 'bevestigd', reserveringId: 'r1' };
  const rij = { id: 'r1', supplierCode: 'Z', supplierName: 'Zaak', customerKey: 'a', datum: dag(3), tijd: '19:00', personen: 2, status: 'bevestigd' };
  const einde = require('../server/kern/ervaring/tafel-einde')({ reserveringen: () => [rij], save: stil, notify: (k, n) => post.push(k + ':' + n.body),
    notifySupplier: stil, sseToCustomer: stil, sseToSupplier: stil, vandaag: () => dag(0) }, { naBesluit: stil, vonkMatch: id => (id === 'r1' ? m : null) });
  assert.equal(einde.zaakAnnuleert({ code: 'Z' }, 'r1', 'Overstroming').ok, true);
  assert.equal(einde.zaakAnnuleert({ code: 'Z' }, 'r1', 'Overstroming').herhaald, true);
  assert.equal(m.status, 'reservering-geweigerd', 'vanaf hier geeft vonk/payment.js het geld terug');
  assert.equal(post.filter(p => /betaling terug/.test(p)).length, 2);
});

test('de bedenktijd duurt een dag, en last-minute annuleren kost niets', async () => {
  const l = await lid(), ver = await mijn(l, await vraag(l, dag(9), '19:00'));
  assert.equal(ver.definitief, false, 'meteen definitief was de fout: de tijd stond er als tekst');
  assert.ok(ver.bedenktijdTot > Date.now() + 23 * 3600000);
  const beleid = require('../server/kern/reservering/beleid'), nu = Date.now();
  const kort = beleid.beginToestand({ datum: dag(0), tijd: '23:59', perDirect: true, nu });
  assert.equal(kort.lastMinute, true); assert.equal(beleid.annuleerBoeteCenten(kort), 0);
  assert.equal(beleid.rijp({ definitief: false, bedenktijdTot: new Date(nu).toISOString() + '86400000' }, nu), true, 'een oude rij loopt gewoon af');
});
