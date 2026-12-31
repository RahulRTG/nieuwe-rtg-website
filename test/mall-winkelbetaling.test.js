/* VOORAF BETALEN IN DE MALL (besluit 30 december 2026): boer en eigen merk via RTG Pay.
   Eerst langs de echte routes met het echte grootboek; daarna de echte bestellus met een
   kassa die de proef bestuurt, voor wat er misgaat. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { startServer, stop, kantoorAlsPersoon, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mallbetaal-'));
let srv, lid, ander, boer, office, olie;
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (pad, body, token) => { const r = await api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
const saldoLid = async (t = lid) => (await goed('/api/pay/overzicht', {}, t)).saldo;
const saldoBoer = async () => (await goed('/api/supplier/pay/overzicht', {}, boer)).saldo;
const voorraad = async () => (await goed('/api/mall/land', { code: 'CANFERRER' }, lid)).producten.find(p => p.id === olie).voorraad;
const boerwerk = async () => (await goed('/api/supplier/boerderij/bestellingen', {}, boer)).open;
const mijn = async id => (await goed('/api/mall/bestellingen', {}, lid)).bestellingen.find(b => b.id === id);
const koop = (sleutel, extra, t = lid) => api('/api/mall/land-bestel', { code: 'CANFERRER', productId: olie, aantal: 2, sleutel, totaal: 24, ...extra }, t);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-WB-1' } });
  const maak = async (naam, phone) => { const t = (await goed('/api/auth/register', { name: 'Echte ' + naam, email: naam + '@example.test', phone, password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(TMP, naam + '@example.test'); return t; };
  lid = await maak('betaler', '0612345631'); ander = await maak('vreemde', '0612345632');
  office = await kantoorAlsPersoon(srv.base);   // op naam: een retour bij het eigen merk is geld, en dat gaat niet met de gedeelde code
  const wie = (await goed('/api/supplier/roster', { code: 'CANFERRER' })).staff.find(x => x.role === 'manager');
  boer = (await goed('/api/supplier/login', { code: 'CANFERRER', staffId: wie.id, pin: '1234' })).token;
  await goed('/api/supplier/boerderij/product', { naam: 'Olie', eenheid: 'fles', voorraad: 10, prijs: 12 }, boer);
  olie = (await goed('/api/mall/land', { code: 'CANFERRER' }, lid)).producten.find(p => p.naam === 'Olie').id;
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('zonder het juiste bedrag gebeurt er niets; het totaal komt van de server', async () => {
  for (const totaal of [undefined, 1, 23.99]) {
    const r = await koop('z' + totaal, { totaal });
    // ZAKT OP: zonder de toets op het bedrag wordt er betaald zonder dat het lid het totaal zag
    assert.equal(r.status, 409); assert.equal(r.body.code, 'BEVESTIG_BEDRAG'); assert.equal(r.body.totaal, 24);
  }
  assert.equal(await voorraad(), 10); assert.equal((await boerwerk()).length, 0);
});

test('betalen: een afschrijving bij een dubbele tik, het geld op het zaaksaldo, en weigeren geeft alles terug', async () => {
  const voor = await saldoBoer();
  const [a, b] = await Promise.all([koop('d1'), koop('d1')]);
  assert.equal(a.status, 200, a.body.error); assert.equal(b.status, 200, b.body.error);
  const id = a.body.bestelling.id; assert.equal(b.body.bestelling.id, id);
  assert.equal(await saldoBoer() - voor, 2400, 'een keer betaald'); assert.equal(await voorraad(), 8);
  assert.equal((await boerwerk())[0].betaald, true); assert.equal((await mijn(id)).betaald, true);
  assert.equal((await api('/api/mall/bestelling/betaal', { id, totaal: 24 }, ander)).status, 404, 'niet van een ander');
  assert.equal((await goed('/api/mall/bestelling/betaal', { id, totaal: 24 }, lid)).herhaald, true);
  assert.equal(await saldoBoer() - voor, 2400);
  const lidVoor = await saldoLid();
  await Promise.all([1, 2].map(() => goed('/api/supplier/boerderij/bestelling', { id, actie: 'weiger', reden: 'Geen oogst' }, boer)));
  assert.equal(await saldoLid() - lidVoor, 2400); assert.equal(await saldoBoer(), voor); assert.equal(await voorraad(), 10);
  assert.equal((await mijn(id)).betaald, false);
});

test('annuleren geeft alles een keer terug', async () => {
  const id = (await koop('a1')).body.bestelling.id, voor = await saldoLid();
  assert.equal((await api('/api/mall/bestelling/annuleer', { id }, ander)).status, 404);
  await Promise.all([1, 2].map(() => goed('/api/mall/bestelling/annuleer', { id }, lid)));
  assert.equal(await saldoLid() - voor, 2400); assert.equal(await voorraad(), 10);
});

const facturen = async () => (await goed('/api/facturen/mijn', {}, lid)).facturen;
async function retour(id, stap, zet) {
  const k = (await goed('/api/commerce/retour/bestellingen', {}, lid)).bestellingen.find(x => x.orderRef === id);
  const rid = (await goed('/api/commerce/retour/vraag', { orderRef: id, koopbaarId: k.koopbaarId, grond: 'defect' }, lid)).retour.id;
  await zet({ id: rid, naar: 'aanvaard' }); await goed('/api/commerce/retour/verstuurd', { id: rid }, lid);
  await zet({ id: rid, naar: 'beoordeeld', staat: 'beschadigd' }); await zet({ id: rid, naar: 'afgehandeld', uitkomst: 'geld-terug' });
  return { rid, centen: k.centen };
}

test('boer: na afronden een factuur; een retour geeft het geld terug met een creditnota', async () => {
  const id = (await koop('r1')).body.bestelling.id;
  for (const actie of ['aanvaard', 'klaar', 'afrond']) await goed('/api/supplier/boerderij/bestelling', { id, actie }, boer);
  assert.ok((await facturen()).some(f => f.ref === id && f.totaal === 24), 'de factuur staat bij het lid');
  const { rid, centen } = await retour(id, null, b => goed('/api/supplier/retour/zet', b, boer));
  assert.equal(centen, 2400);
  const voor = await saldoLid();
  const r = await goed('/api/supplier/retour/uitvoeren', { id: rid }, boer); await goed('/api/supplier/retour/uitvoeren', { id: rid }, boer);
  assert.equal(await saldoLid() - voor, 2400); assert.ok(r.retour.besluit.creditnota.nummer);
  assert.equal((await mijn(id)).betaald, false);
});

test('eigen merk: het lid betaalt inclusief btw aan RTG; retour langs het kantoor geeft geld en creditnota', async () => {
  const p = (await goed('/api/mall/eigen', {}, lid)).producten.find(x => x.slug === 'rtg-pda');
  const vraag = await api('/api/mall/bestel', { slug: p.slug, aantal: 1, sleutel: 'e1' }, lid);
  assert.equal(vraag.status, 409); assert.equal(vraag.body.totaal, Math.round(p.eenmalig * 121) / 100);
  assert.equal(vraag.body.btw, Math.round(p.eenmalig * 21) / 100);
  const centen = Math.round(vraag.body.totaal * 100);
  const id = (await goed('/api/mall/bestel', { slug: p.slug, aantal: 1, sleutel: 'e1', totaal: vraag.body.totaal }, lid)).bestelling.id;
  for (const actie of ['aanvaard', 'klaar', 'afrond']) await goed('/api/office/mall/bestelling', { id, actie }, office);
  const { rid } = await retour(id, null, b => goed('/api/office/mall/retour', b, office));
  const voor = await saldoLid();
  for (const _ of [1, 2]) await goed('/api/office/mall/retour', { id: rid, naar: 'terugbetaald' }, office);
  assert.equal(await saldoLid() - voor, centen, 'een keer terug, via RTG Pay');
  assert.ok((await goed('/api/office/mall/bestellingen', {}, office)).retouren.find(x => x.id === rid).besluit.creditnota);
});

/* ---- met een bestuurbare kassa ---- */
function wereld() {
  const zaak = { code: 'B', name: 'Boer', boerderij: { producten: [{ id: 'p', naam: 'Ei', prijs: 2, voorraad: 5 }] } };
  const data = { winkelBestellingen: [], suppliers: [zaak] }, kas = { in: null, uit: null, bon: null }, geboekt = new Map(), post = [];
  const pay = { betaalZaak: async o => { if (kas.in) return kas.in(o); geboekt.set(o.idem, o.centen); return { ok: true }; }, ontvangstZaak: () => kas.bon,
    huisIn: async o => { geboekt.set(o.idem, o.centen); return { ok: true }; }, ontvangstHuis: () => kas.bon,
    terugZaak: async o => { if (kas.uit) return kas.uit(o); geboekt.set(o.idem, -o.centen); return { ok: true }; } };
  const ctx = { db: { data }, save() {}, crypto, boerVan: c => (c === 'B' ? zaak : null), notify: (k, n) => post.push(n.body), notifySupplier: (k, n) => post.push('boer: ' + n.body), payVan: () => pay, facturatieVan: () => null };
  const orders = require('../server/kern/mall/winkelorders')(ctx).winkelOrders, p = zaak.boerderij.producten[0];
  const plaats = (sleutel = 's', totaal = 4, pas = 'rtg') => ctx.winkelorders.plaats({ key: 'user-1', codenaam: 'Valk', pas }, { product: 'p', productNaam: 'Ei', aantal: 2, prijs: { stuk: 2, totaal: 4 }, leverancier: 'B', leverancierNaam: 'Boer' },
    { sleutel, totaal }, kijk => { if (!kijk) p.voorraad -= 2; return null; });
  return { data, kas, geboekt, post, orders, p, plaats, rij: () => data.winkelBestellingen[0] };
}
const UUR = 3600000;

test('onvoldoende saldo laat niets achter; daarna kan het gewoon opnieuw', async () => {
  const w = wereld(); w.kas.in = () => ({ status: 402, error: 'Te weinig saldo.' });
  assert.equal((await w.plaats()).status, 402);
  assert.equal(w.p.voorraad, 5); assert.equal(w.data.winkelBestellingen.length, 0); assert.equal(w.post.length, 0);
  w.kas.in = null; assert.equal((await w.plaats()).ok, true); assert.equal(w.p.voorraad, 3);
});

test('onzekere betaling: de boer ziet niets, onbetaald vervalt na een uur en de voorraad komt vrij', async () => {
  const w = wereld(); w.kas.in = () => { throw new Error('weg'); };
  assert.equal((await w.plaats()).status, 503);
  assert.equal(w.orders.voorVerkoper('B').open.length, 0); assert.equal((await w.orders.verkoperStap('B', w.rij().id, 'aanvaard')).status, 404);
  assert.equal(await w.orders.verloop(Date.now() + UUR / 2), 0);
  // ZAKT OP: zonder deze beurt houdt een onbetaalde bestelling de voorraad voor altijd vast
  assert.equal(await w.orders.verloop(Date.now() + 2 * UUR), 1);
  assert.equal(w.rij().status, 'vervallen'); assert.equal(w.p.voorraad, 5);
  // het antwoord viel weg, dus "niets afgeschreven" weet hier niemand (test/lusgeld-mall.test.js)
  assert.match(w.post.join(), /geen bevestiging van uw betaling/);
});

test('bleek er toch betaald, dan gaat de bestelling door in plaats van te vervallen', async () => {
  const w = wereld(); w.kas.in = () => { throw new Error('weg'); }; await w.plaats();
  w.kas.in = null; w.kas.bon = { ok: true };
  await w.orders.verloop(Date.now() + 2 * UUR);
  assert.equal(w.rij().status, 'nieuw'); assert.equal(w.p.voorraad, 3); assert.equal(w.orders.voorVerkoper('B').open.length, 1);
});

test('annuleren terwijl de betaling nog loopt: komt zij alsnog binnen, dan gaat het geld meteen terug', async () => {
  const w = wereld(); let door; w.kas.in = o => new Promise(r => { door = () => { w.geboekt.set(o.idem, o.centen); r({ ok: true }); }; });
  const bezig = w.plaats(); const id = w.rij().id;
  assert.equal((await w.orders.koperAnnuleert('user-1', id)).ok, true); assert.equal(w.p.voorraad, 5);
  door(); assert.equal((await bezig).status, 409);
  assert.equal(w.geboekt.get('mall-terug:' + id), -400); assert.equal(w.rij().status, 'geannuleerd'); assert.equal(w.p.voorraad, 5);
});

test('lukt terugbetalen niet, dan verandert de stand niet; na twee weken zonder reactie komt alles terug', async () => {
  const w = wereld(); const id = (await w.plaats()).bestelling.id;
  w.kas.uit = () => ({ status: 402, error: 'De zaak heeft te weinig saldo.' });
  assert.equal((await w.orders.verkoperStap('B', id, 'weiger', 'Op')).status, 400);
  assert.equal((await w.orders.verkoperStap('B', id, 'weiger', 'Uitverkocht')).status, 402);
  assert.equal(await w.orders.verloop(Date.now() + 15 * 24 * UUR), 0);
  assert.equal(w.rij().status, 'nieuw'); assert.equal(w.p.voorraad, 3);
  w.kas.uit = null; await w.orders.verloop(Date.now() + 15 * 24 * UUR);
  assert.equal(w.rij().status, 'vervallen'); assert.equal(w.geboekt.get('mall-terug:' + id), -400); assert.equal(w.p.voorraad, 5);
  assert.match(w.post.join(), /4,00 staat weer op uw RTG Pay/);
});

test('commissie en omzet: na afronden 15, 5 of 0 procent volgens de afspraak, een retour geeft haar terug', async () => {
  const { mallverkopen, mallomzet } = require('../server/kern/mall/verkoopvorm'), { huis } = require('./lib/commissiehuis');
  const { maakCommissierekening } = require('../server/kern/commercie/commissierekening');
  for (const [zaakpas, pas, pct] of [['business', 'gratis', 5], ['gratis', 'rtg', 15], ['business', 'rtg', 0]]) {
    const w = wereld(), h = huis({ pas: zaakpas }); h.klok = Date.now() - UUR;
    h.afspraak.aanvaardAfspraak('B', { versie: require('../server/kern/commercie/commissiematrix').VERSIE, land: 'NL', door: 'M' }); h.klok = Date.now();
    const boek = []; const rek = maakCommissierekening({ verkopen: c => mallverkopen(w.data.winkelBestellingen, c), save() {}, afspraken: h.afspraak, rekPartner: c => 'partner:' + c,
      zaakMet: () => ({ code: 'B' }), btwTarief: () => 0, boekAsync: async b => { boek.push(b); return { ok: true, boeking: { id: 'x' + boek.length } }; }, boekBekend: async () => ({ status: 404 }) });
    const id = (await w.plaats('s', 4, pas)).bestelling.id;
    await rek.verrekenCommissie(); assert.equal(boek.length, 0, 'voor levering kost het niets');
    assert.equal(mallomzet(w.data.winkelBestellingen, 'B').length, 0);
    for (const a of ['aanvaard', 'klaar', 'afrond']) await w.orders.verkoperStap('B', id, a);
    await rek.verrekenCommissie(); await rek.verrekenCommissie();
    assert.equal(w.rij().verkoopcommissie.pct, pct);
    if (!pct) { assert.equal(boek.length, 0); continue; }
    assert.equal(boek.length, 1); assert.equal(boek[0].van, 'partner:B');
    w.orders.retourBetaald(id, 400); w.orders.retourBetaald(id, 400);
    await rek.verrekenCommissie(); await rek.verrekenCommissie();
    assert.equal(boek.length, 2); assert.equal(boek[1].naar, 'partner:B'); assert.equal(boek[1].centen, boek[0].centen);
    assert.deepEqual(mallomzet(w.data.winkelBestellingen, 'B').map(o => o.items[0].price * o.items[0].qty), [4, -4]);
  }
});
