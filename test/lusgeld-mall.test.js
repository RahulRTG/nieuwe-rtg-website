/* EEN MALL-BETALING WAARVAN HET ANTWOORD WEGVIEL (nalezen van 31 december 2026).
   Er is betaald, RTG weet het nog niet, en dan stopt de bestelling. Het geld moet terug,
   een keer, en niemand mag intussen lezen dat er niets is afgeschreven.

   Draai los: node --test test/lusgeld-mall.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const UUR = 3600000;

function wereld() {
  const zaak = { code: 'B', name: 'Boer', boerderij: { producten: [{ id: 'p', naam: 'Ei', prijs: 2, voorraad: 5 }] } };
  const data = { winkelBestellingen: [], suppliers: [zaak] }, h = { bon: null, terug: [], post: [], uit: null, in: async () => { throw new Error('weg'); } };
  const pay = { betaalZaak: o => h.in(o), ontvangstZaak: () => h.bon, terugZaak: async o => { if (h.uit) return h.uit; h.terug.push([o.idem, o.centen]); return { ok: true }; } };
  const ctx = { db: { data }, save() {}, crypto, boerVan: () => zaak, notify: (k, n) => h.post.push(n.body), notifySupplier: (k, n) => h.post.push('boer: ' + n.body), payVan: () => pay, facturatieVan: () => null };
  h.pay = pay; h.orders = require('../server/kern/mall/winkelorders')(ctx).winkelOrders; h.p = zaak.boerderij.producten[0];
  h.plaats = () => ctx.winkelorders.plaats({ key: 'k', codenaam: 'Valk', pas: 'rtg' }, { product: 'p', productNaam: 'Ei', aantal: 2, prijs: { stuk: 2, totaal: 4 }, leverancier: 'B', leverancierNaam: 'Boer' },
    { sleutel: 's', totaal: 4 }, kijk => { if (!kijk) h.p.voorraad -= 2; return null; });
  h.rij = () => data.winkelBestellingen[0]; h.zin = () => h.orders.vanKoper('k')[0].afrekenen;
  return h;
}

test('het antwoord viel weg en de koper annuleert: het geld is al terug bij het annuleren', async () => {
  const h = wereld(); assert.equal((await h.plaats()).status, 503); h.bon = { ok: true };
  const r = await h.orders.koperAnnuleert('k', h.rij().id);
  assert.deepEqual([r.ok, r.terugCenten, h.terug], [true, 400, [['mall-terug:' + h.rij().id, 400]]]);
  await h.orders.verloop(Date.now() + UUR); await h.orders.verloop(Date.now() + 2 * UUR);
  assert.equal(h.terug.length, 1); assert.equal(h.p.voorraad, 5);
});

test('de betaling blijkt pas na het annuleren: de uurronde geeft haar een keer terug, en niemand leest "niets afgeschreven"', async () => {
  const h = wereld(); await h.plaats();
  const r = await h.orders.koperAnnuleert('k', h.rij().id);
  assert.match(r.let, /geen bevestiging/); assert.match(h.zin(), /geen bevestiging.*vanzelf terug/);
  await h.orders.verloop(Date.now()); assert.equal(h.terug.length, 0);
  h.bon = { ok: true }; await h.orders.verloop(Date.now()); await h.orders.verloop(Date.now());
  assert.deepEqual(h.terug, [['mall-terug:' + h.rij().id, 400]]); assert.match(h.zin(), /staat weer op/);
});

test('vervallen na een uur met een open poging: de melding zegt niet dat er niets is afgeschreven; later geld gaat terug', async () => {
  const h = wereld(); await h.plaats(); await h.orders.verloop(Date.now() + 2 * UUR);
  assert.equal(h.rij().status, 'vervallen'); assert.doesNotMatch(h.post.join(), /niets afgeschreven/); assert.match(h.post.join(), /geen bevestiging/);
  h.bon = { ok: true }; await h.orders.verloop(Date.now() + 3 * UUR); assert.equal(h.terug.length, 1);
});

test('een bewijs dat niet klopt is geen bewijs', async () => {
  const h = wereld(); await h.plaats(); h.bon = { status: 409, code: 'BETAALBEWIJS_CONFLICT', error: 'x' };
  await h.orders.koperAnnuleert('k', h.rij().id); await h.orders.verloop(Date.now());
  assert.equal(h.terug.length, 0); assert.match(h.zin(), /geen bevestiging/);
});

test('de boer heeft te weinig saldo: annuleren lukt, de boer hoort het een keer en later komt het terug', async () => {
  const h = wereld(); await h.plaats(); h.bon = { ok: true }; h.uit = { status: 402, error: 'Te weinig saldo.' };
  assert.equal((await h.orders.koperAnnuleert('k', h.rij().id)).ok, true); assert.equal(h.rij().status, 'geannuleerd');
  await h.orders.verloop(Date.now()); await h.orders.verloop(Date.now());
  assert.equal(h.post.filter(x => /saldo is te laag/.test(x)).length, 1); assert.match(h.zin(), /komt terug/);
  h.uit = null; await h.orders.verloop(Date.now()); assert.equal(h.terug.length, 1);
});

test('het lid wist zijn account: een open bestelling stopt en het geld is terug voor de rekening weg is', async () => {
  const h = wereld(); await h.plaats(); h.rij().poging = h.rij().poging || { at: new Date().toISOString() }; assert.equal(h.orders.onzeker('k').length, 1); h.bon = { ok: true };
  assert.deepEqual(h.orders.onzeker('k'), [], 'bevestigd geld gaat vanzelf terug');
  await h.orders.vertrek('k'); assert.equal(h.terug.length, 1); assert.equal(h.rij().status, 'geannuleerd');
});

test('RTG Pay zegt nee bij een tweede poging: er staat niets open en dat mag het lid lezen', async () => {
  const h = wereld(); await h.plaats(); h.in = async () => ({ status: 402, error: 'Te weinig saldo.' });
  assert.equal((await h.orders.koperBetaalt('k', h.rij().id, 4)).status, 402);
  await h.orders.koperAnnuleert('k', h.rij().id); assert.equal(h.zin(), 'Er is niets afgeschreven.');
});

test('de koper annuleert terwijl zijn betaling net is geboekt: de verkoper die de bestelling zag, hoort ook dat zij stopte', async () => {
  const h = wereld(); let klaar, terug; const geld = new Promise(j => { klaar = j; }), retour = new Promise(j => { terug = j; });
  h.in = async () => { h.bon = { ok: true }; await geld; return { ok: true }; };
  const pay = h.pay, echt = pay.terugZaak; pay.terugZaak = async o => { await retour; return echt(o); };
  const plaats = h.plaats(); while (!h.rij() || !h.bon) await new Promise(setImmediate);
  const weg = h.orders.koperAnnuleert('k', h.rij().id); await new Promise(setImmediate);
  klaar(); await plaats; terug(); assert.equal((await weg).ok, true);
  assert.deepEqual([h.rij().status, h.terug.length, h.p.voorraad], ['geannuleerd', 1, 5]);
  const boer = h.post.filter(x => /^boer: /.test(x));
  assert.equal(boer.some(x => /bestelde/.test(x)), true); assert.match(boer.at(-1), /annuleerde/);
});
