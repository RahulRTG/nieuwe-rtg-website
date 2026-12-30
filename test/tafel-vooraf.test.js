/* VOORAF BETALEN VOOR EEN TAFEL, over echte routes: de zaak stelt een bedrag in, de
   gast ziet en betaalt het, en daarna alle wegen: van de rekening af, terug, of voor
   de zaak, met klacht. En wie niet betaalt, houdt geen tafel vast.
   Draai los: node --test test/tafel-vooraf.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./eten-lus-helper');
const { keurLidGoed, wachtOpWaarde } = require('./helper');
const tijdzone = require('../server/kern/tijdzone');

let o;
test.before(async () => { o = await opzet({ naam: 'vooraf' }); });
test.after(async () => { if (o) await o.dicht(); });
const dag = n => tijdzone.plusDagen(tijdzone.datumIn(), n);
const ok = async (pad, body, token) => { const r = await o.post(pad, body, token); assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 250)); return r.body; };
const lid = async (centen = 20000) => { const t = await o.lid(); await keurLidGoed(o.base, t, (await ok('/api/state', {}, t)).state.user.codename);
  if (centen) await ok('/api/pay/oplaad', { centen, idem: 'vooraf-' + t.slice(-12) }, t); return t; };
const saldo = async t => (await ok('/api/pay/overzicht', {}, t)).saldo;
const mijn = async (t, id) => (await ok('/api/reserveringen/mijn', {}, t)).reserveringen.find(r => r.id === id);
const hoort = async (t, re) => (await o.gastPost(t)).filter(n => re.test(n.body));
const stel = aanbetaling => o.post('/api/supplier/settings', { aanbetaling }, o.MGR);
const vraag = (t, datum, tijd, meer) => o.post('/api/reserveer', { supplierCode: 'KIKUNOI', datum, tijd, personen: 2, ...meer }, t);
async function betaald(t, datum, tijd) {
  const r = (await ok('/api/reserveer', { supplierCode: 'KIKUNOI', datum, tijd, personen: 2, aanbetalingCenten: 2000 }, t)).reservering;
  await ok('/api/reservering/betaal', { id: r.id, centen: 2000 }, t);
  return r.id;
}
const beslis = (id, action) => ok('/api/supplier/reservering/beslis', { id, action }, o.MGR);
const VANDAAG = ['23:58', '23:59'];

test('de instelling: zonder bedrag niets vooraf, met bedrag staat het aan tot de zaak het uitzet', async () => {
  const t = await lid(0), d = dag(20);
  const vrij = await vraag(t, d, '12:00');
  assert.equal(vrij.status, 200); assert.equal(vrij.body.reservering.status, 'aangevraagd');
  assert.equal((await o.post('/api/supplier/settings', { aanbetaling: { perPersoon: 10 } }, o.MENS)).status, 403, 'alleen de manager');
  assert.equal((await stel({ perPersoon: 9999 })).status, 400);
  assert.equal((await stel({ perPersoon: 10 })).status, 200);
  const slot = (await ok('/api/foodcourt/tijden', { code: 'KIKUNOI', datum: d, personen: 3 }, t)).slots[0];
  assert.equal(slot.vooraf.centen, 3000);
  assert.match(slot.vooraf.voorwaarden, /€ 30,00 \(€ 10,00 per persoon\).*van uw rekening af.*binnen 24 uur.*komt u niet, dan houdt de zaak/);
  const nee = await vraag(t, d, '13:00');
  assert.deepEqual([nee.status, nee.body.code, nee.body.aanbetaling.centen], [409, 'BEVESTIG_AANBETALING', 2000]);
  assert.equal((await vraag(t, d, '13:00', { aanbetalingCenten: 1 })).status, 409, 'een ander bedrag is geen akkoord');
  await stel({ aan: false });
  assert.equal((await vraag(t, d, '13:00')).status, 200, 'uit is uit');
  await stel({ aan: true });
  assert.equal((await mijn(t, vrij.body.reservering.id)).aanbetaling, undefined, 'een lopende tafel verandert niet mee');
});

test('betalen: een keer, alleen door de gast, en de zaak hoort het pas daarna', async () => {
  const t = await lid(), ander = await lid(0), voor = await saldo(t), d = dag(5);
  const r = (await vraag(t, d, '12:30', { aanbetalingCenten: 2000 })).body.reservering;
  assert.equal(r.status, 'wacht-op-betaling'); assert.ok(!JSON.stringify(r.aanbetaling).includes('codenaam'));
  const bord = async () => (await ok('/api/supplier/state', {}, o.MGR)).state.reserveringen.find(x => x.id === r.id);
  assert.equal(await bord(), undefined, 'onbetaald staat niet bij de zaak');
  assert.equal((await o.post('/api/reservering/betaal', { id: r.id, centen: 2000 }, ander)).status, 404);
  assert.equal((await o.post('/api/reservering/betaal', { id: r.id }, t)).body.code, 'BEVESTIG_BEDRAG');
  const beide = await Promise.all([1, 2].map(() => o.post('/api/reservering/betaal', { id: r.id, centen: 2000 }, t)));
  assert.deepEqual(beide.map(x => x.status), [200, 200]);
  assert.equal(await saldo(t), voor - 2000);
  const b = await bord();
  assert.equal(b.status, 'aangevraagd'); assert.match(b.aanbetaling.uitleg, /Vooraf betaald: € 20,00/);
  assert.equal((await o.zaakPost()).filter(n => n.body.includes(d + ' 12:30') && /vooraf betaald/.test(n.body)).length, 1);
});

test('op tijd annuleren, weigeren, een nee op een andere tijd en een zaak die annuleert: alles terug, een keer', async () => {
  const t = await lid(), voor = await saldo(t), d = dag(6);
  const a = await betaald(t, d, '12:00'); await beslis(a, 'bevestig');
  assert.equal((await mijn(t, a)).aanbetaling.terugBijAnnuleren, true, 'binnen de bedenktijd');
  await ok('/api/reservering/annuleer', { id: a }, t);
  assert.equal(await saldo(t), voor); assert.equal((await mijn(t, a)).aanbetaling.stand, 'terug');
  assert.equal((await o.post('/api/reservering/annuleer', { id: a }, t)).status, 409);
  const b = await betaald(t, d, '12:30'); await beslis(b, 'weiger'); assert.equal(await saldo(t), voor, 'geweigerd');
  const c = await betaald(t, d, '13:00');
  await ok('/api/supplier/reservering/tegenvoorstel', { id: c, tijd: '14:00', geldigMin: 60 }, o.MGR);
  await ok('/api/reservering/tegenvoorstel', { id: c, akkoord: false }, t); assert.equal(await saldo(t), voor, 'nee op een andere tijd');
  const e = await betaald(t, d, '13:30'); await beslis(e, 'bevestig');
  await ok('/api/supplier/reservering/annuleer', { id: e, reden: 'De keuken ligt stil' }, o.MGR);
  assert.equal(await saldo(t), voor, 'de zaak annuleert');
  assert.equal((await hoort(t, /staat terug op uw RTG-saldo/)).length, 4);
});

test('komt de gast, dan gaat het van de rekening af: aan de kassa, op het tafelticket en in de zaal', async () => {
  const t = await lid(), voor = await saldo(t);
  const tafels = (await ok('/api/supplier/tafelplan', {}, o.MGR)).tafels.filter(x => x.status === 'vrij').map(x => x.name);
  const komt = async (tijd, tafel) => { const id = await betaald(t, dag(0), tijd); await beslis(id, 'bevestig');
    await ok('/api/supplier/reservering/tafel', { id, tafel }, o.MGR); await ok('/api/supplier/reservering/komst', { id, actie: 'aangekomen' }, o.MGR); return id; };
  // de kassa: 50 op de tafel, 20 vooraf
  const a = await komt(VANDAAG[0], tafels[0]);
  await ok('/api/supplier/pos/sale', { total: 50, desc: 'Diner', method: 'tafel', room: tafels[0] }, o.MGR);
  const af = await Promise.all([1, 2].map(() => o.post('/api/supplier/pos/checkout', { room: tafels[0], method: 'contant' }, o.MGR)));
  const goed = af.filter(x => x.status === 200); assert.ok(goed.length >= 1);
  assert.deepEqual([goed[0].body.voorafCenten, goed[0].body.restCenten], [2000, 3000]);
  const pos = (await ok('/api/supplier/state', {}, o.MGR)).state.pos;
  assert.match(JSON.stringify(pos), /"total":20,[^}]*"method":"rtgpay"|"method":"rtgpay"[^}]*"total":20/, 'de bon zegt hoe elk deel is betaald');
  assert.equal((await mijn(t, a)).aanbetaling.stand, 'verrekend');
  await ok('/api/supplier/reservering/komst', { id: a, actie: 'vertrokken' }, o.MGR);
  assert.equal(await saldo(t), voor - 2000, 'niet nog eens terug');
  // de zaal: een rekening van minder dan 20, de rest gaat terug
  const b = await komt(VANDAAG[1], tafels[1]);
  const rek = (await ok('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel: tafels[1], gasten: 2 }, o.MGR)).rekening.id;
  await ok('/api/supplier/horeca/rekening/regel', { rekeningId: rek, itemId: o.item.id, aantal: 1 }, o.MGR);
  const beeld = (await ok('/api/supplier/horeca/rekening', { rekeningId: rek }, o.MGR)).rekening;
  const deel = Math.min(2000, beeld.openstaand); assert.equal(beeld.voorafCenten, deel);
  const bet = await ok('/api/supplier/horeca/betaal', { rekeningId: rek, wijze: 'pin' }, o.MGR);
  assert.equal(bet.gesloten, true); assert.equal(bet.rekening.betalingen.find(x => x.wijze === 'vooraf').centen, deel);
  await wachtOpWaarde(async () => (await saldo(t)) === voor - 2000 - deel, { wat: 'wat overbleef is terug' });
  assert.equal((await mijn(t, b)).aanbetaling.verrekendCenten, deel);
});

test('aan de kassa met een betaalcode: de gast betaalt alleen de rest, en een herhaling betaalt niets', async () => {
  const t = await lid(), voor = await saldo(t);
  const tafel = (await ok('/api/supplier/tafelplan', {}, o.MGR)).tafels.find(x => x.status === 'vrij').name;
  const id = await betaald(t, dag(0), VANDAAG[1]); await beslis(id, 'bevestig');
  await ok('/api/supplier/reservering/tafel', { id, tafel }, o.MGR); await ok('/api/supplier/reservering/komst', { id, actie: 'aangekomen' }, o.MGR);
  await ok('/api/supplier/pos/sale', { total: 50, desc: 'Diner', method: 'tafel', room: tafel }, o.MGR);
  const uit = lijf => o.post('/api/supplier/pos/checkout', { room: tafel, method: 'rtgpay', idem: 'uit-' + id, ...lijf }, o.MGR);
  // een code die niet bestaat: geweigerd, en het deel vooraf blijft van de gast
  assert.notEqual((await uit({ payCode: 'XXXXXX', idem: 'mis-' + id })).status, 200);
  assert.equal((await mijn(t, id)).aanbetaling.stand, 'betaald');
  const { code } = await ok('/api/pay/kascode', { maxCenten: 50000 }, t);
  const een = await uit({ payCode: code });
  assert.equal(een.status, 200, JSON.stringify(een.body));
  assert.deepEqual([een.body.voorafCenten, een.body.restCenten, een.body.sale.total], [2000, 3000, 30]);
  const nog = await uit({ payCode: code });
  assert.equal(nog.status, 200); assert.equal(nog.body.sale.id, een.body.sale.id);
  assert.equal(await saldo(t), voor - 5000);
  assert.equal((await mijn(t, id)).aanbetaling.stand, 'verrekend');
  const pos = JSON.stringify((await ok('/api/supplier/state', {}, o.MGR)).state.pos);
  assert.equal(pos.split('"Aanbetaling tafel ' + tafel + '"').length - 1 >= 1, true, 'het deel vooraf heeft zijn eigen bon');
});

test('het tafelticket trekt het vooraf betaalde deel af', async () => {
  const t = await lid(), tafel = (await ok('/api/supplier/tafelplan', {}, o.MGR)).tafels.find(x => x.status === 'vrij').name;
  const id = await betaald(t, dag(0), VANDAAG[1]); await beslis(id, 'bevestig');
  await ok('/api/supplier/reservering/tafel', { id, tafel }, o.MGR); await ok('/api/supplier/reservering/komst', { id, actie: 'aangekomen' }, o.MGR);
  const b = await o.post('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: o.item.id, qty: 40 }], table: tafel, pay: 'tafel' }, t);
  assert.equal(b.status, 200, JSON.stringify(b.body).slice(0, 200));
  const tik = await ok('/api/supplier/tafelticket', { table: tafel }, o.MGR);
  assert.equal(tik.voorafCenten, 2000);
  const af = await ok('/api/supplier/tafelticket/afrekenen', { table: tafel, zegel: tik.ticket.zegel, at: tik.ticket.at, method: 'contant' }, o.MGR);
  assert.equal(af.restCenten, Math.round(af.subtotaal * 100) - 2000);
  assert.equal((await mijn(t, id)).aanbetaling.stand, 'verrekend');
});

test('niemand aan de kassa: wat niet is verrekend gaat bij vertrek terug', async () => {
  const t = await lid(), voor = await saldo(t), id = await betaald(t, dag(0), VANDAAG[1]);
  await beslis(id, 'bevestig'); await ok('/api/supplier/reservering/komst', { id, actie: 'aangekomen' }, o.MGR);
  await ok('/api/supplier/reservering/komst', { id, actie: 'vertrokken' }, o.MGR);
  assert.equal(await saldo(t), voor);
});

test('de klok verder: te laat annuleren en no-show zijn voor de zaak, met klacht en teruggave; stilte is terug; onbetaald is weg', async () => {
  const t = await lid(), voor = await saldo(t);
  const laat = await betaald(t, dag(5), '19:00'); await beslis(laat, 'bevestig');
  const weg = await betaald(t, dag(2), '12:00'); await beslis(weg, 'bevestig');
  const stil = await betaald(t, dag(1), '12:00'); await beslis(stil, 'bevestig');
  const zwijgt = await betaald(t, dag(8), '12:00');                       // de zaak antwoordt nooit
  const los = (await vraag(t, dag(9), '12:00', { aanbetalingCenten: 2000 })).body.reservering.id;  // nooit betaald
  assert.equal((await o.post('/api/supplier/reservering/komst', { id: weg, actie: 'no-show' }, o.MGR)).status, 409, 'niet voor het tijdstip');
  const drie = (await vraag(await lid(), dag(9), '12:00', { aanbetalingCenten: 2000 })).status; assert.equal(drie, 200);
  await o.herstart({ RTG_KLOK: '+60u' });

  const l = await mijn(t, laat); assert.equal(l.aanbetaling.terugBijAnnuleren, false); assert.match(l.aanbetaling.uitleg, /houdt de zaak/);
  await ok('/api/reservering/annuleer', { id: laat }, t);
  assert.equal((await mijn(t, laat)).aanbetaling.stand, 'behouden');
  assert.equal((await mijn(t, los)).status, 'verlopen');
  assert.equal((await o.post('/api/reservering/betaal', { id: los, centen: 2000 }, t)).status, 409);
  assert.equal((await hoort(t, /niet op tijd\. De tafel is vrijgegeven/)).length, 1);

  // stil en zwijgt zijn terug; laat en weg niet
  await wachtOpWaarde(async () => { await mijn(t, stil); return (await saldo(t)) === voor - 4000; }, { wat: 'stilte van de zaak is geld terug' });
  assert.equal((await mijn(t, stil)).aanbetaling.stand, 'terug'); assert.equal((await mijn(t, zwijgt)).status, 'verlopen');

  await ok('/api/supplier/reservering/komst', { id: weg, actie: 'no-show' }, o.MGR);
  const bericht = (await hoort(t, /niet bent gekomen\. Zij houdt de € 20,00.*klacht/))[0];
  assert.equal(bericht.link, '/apps/mijnmall.html?klachtover=reservering%3A' + weg + '#bestellingen');
  assert.equal((await o.post('/api/service/klacht', { soort: 'reservering', ref: weg, tekst: 'Ik zat er wel, aan tafel twee.' }, t)).status, 200);
  assert.equal((await o.post('/api/supplier/reservering/aanbetaling/terug', { id: weg, reden: 'x' }, o.MENS)).status, 403);
  assert.equal((await o.post('/api/supplier/reservering/aanbetaling/terug', { id: weg }, o.MGR)).status, 400);
  const terug = await Promise.all([1, 2].map(() => o.post('/api/supplier/reservering/aanbetaling/terug', { id: weg, reden: 'U was er inderdaad' }, o.MGR)));
  assert.deepEqual(terug.map(x => x.status), [200, 200]);
  await wachtOpWaarde(async () => (await saldo(t)) === voor - 2000, { wat: 'een keer terug' });
  assert.equal((await hoort(t, /De zaak schrijft: U was er inderdaad/)).length, 1);
});
