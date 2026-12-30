/* EEN MISLUKTE AFDRACHT AAN DE RTFOUNDATION GAAT NIET STIL VERLOREN.

   Bij de afwikkeling van een lidmaatschapsfactuur wordt het Foundation-deel
   geboekt (fonds.boekAfdracht). Mislukte dat, dan ving een lege catch de fout:
   de factuur was betaald, de bijdrage ontbrak, en niemand wist het. De
   betaalprovider biedt een geslaagde betaling niet opnieuw aan, dus er kwam
   ook geen tweede kans. Zie server/kern/settlement.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakSettlement } = require('../server/kern/settlement');

function wereld() {
  const db = { data: { invoices: [{ id: 'F1', desc: 'RTG Pass lidmaatschap', bijdrage: 25, status: 'open' }] } };
  const fouten = [], geboekt = [];
  const fonds = { stuk: true, isAbonnement: d => /lidmaatschap/i.test(d),
    async boekAfdracht(o) { if (fonds.stuk) throw new Error('grootboek onbereikbaar'); geboekt.push(o); return { id: 'RTF-1' }; } };
  const settle = maakSettlement({ db, save() {}, accounts: {}, fonds,
    log: { error: (m, x) => fouten.push([m, x]), warn() {}, info() {} }, dpRegistreerMunt() {}, dpRegistreerBevestigd() {} });
  return { db, fonds, settle, fouten, geboekt };
}
const CTX = { soort: 'factuur', invoiceId: 'F1', wie: 'Codenaam' };

test('mislukt de afdracht, dan is de factuur betaald EN staat de afdracht als open post', async () => {
  const w = wereld();
  const r = await w.settle(CTX, { id: 'pi_1', centen: 2500, hoe: 'kaart' });
  assert.equal(r.ok, true, 'de afdracht blokkeert de afwikkeling niet');
  assert.equal(w.db.data.invoices[0].status, 'paid');
  // ZAKT OP: met de oude lege catch bestaat er geen open post en geen foutregel
  const open = w.settle.afdrachtenOpen();
  assert.equal(open.length, 1);
  assert.deepEqual([open[0].invoiceId, open[0].wie, open[0].bijdrage, open[0].betaalId], ['F1', 'Codenaam', 25, 'pi_1']);
  assert.equal(w.fouten.length, 1, 'en het staat als fout in het log');
  assert.match(w.fouten[0][0], /NIET geboekt/);
});

test('de inhaalronde boekt hem alsnog, precies een keer, en ruimt de open post op', async () => {
  const w = wereld();
  await w.settle(CTX, { id: 'pi_1', centen: 2500, hoe: 'kaart' });
  const mis = await w.settle.haalAfdrachtenIn();
  assert.deepEqual([mis.geboekt, mis.open], [0, 1], 'zolang het fonds stuk is, blijft de post staan');
  assert.equal(w.settle.afdrachtenOpen()[0].pogingen, 2);
  w.fonds.stuk = false;
  const goed = await w.settle.haalAfdrachtenIn();
  assert.deepEqual([goed.geboekt, goed.open], [1, 0]);
  assert.equal(w.geboekt.length, 1);
  assert.deepEqual([w.geboekt[0].invoiceId, w.geboekt[0].bijdrage], ['F1', 25]);
  assert.equal((await w.settle.haalAfdrachtenIn()).geprobeerd, 0, 'een volgende ronde heeft niets meer te doen');
  assert.equal(w.geboekt.length, 1);
});

test('lukt de afdracht meteen, dan ontstaat er geen open post', async () => {
  const w = wereld(); w.fonds.stuk = false;
  await w.settle(CTX, { id: 'pi_1', centen: 2500, hoe: 'kaart' });
  assert.equal(w.geboekt.length, 1); assert.equal(w.settle.afdrachtenOpen().length, 0);
});
