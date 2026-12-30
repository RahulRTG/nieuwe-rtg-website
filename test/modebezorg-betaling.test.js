/* Modebezorging vooraf betalen: wat er gebeurt als RTG Pay weigert, wegvalt of de
   winkel te weinig saldo heeft voor een terugbetaling. De echte betaaldeelmodule en
   de echte winkel- en koerierkant, met een kassa die de proef bestuurt.
   De gewone weg staat in test/modebezorg.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakModebezorg } = require('../server/kern/modebezorg');

function wereld() {
  const winkel = { code: 'W', name: 'Winkel', type: 'retail', modebezorg: { aan: true, kosten: 5, gratisVanaf: 500, waardegrensId: 500 }, artikelen: [{ varianten: [{ vsku: 'v1', voorraad: 0 }] }] };
  const data = { modeBezorg: [], retailApart: [{ id: 'a1', key: 'user-1', supplierCode: 'W', status: 'apart', vsku: 'v1', artikelNaam: 'Jas', price: 40 }] };
  const boekingen = new Map(), kas = { betaal: null, terug: null, ontvangst: null, betaalTikken: 0 }, gemeld = [];
  const pay = {
    betaalZaak: async o => { kas.betaalTikken++; if (kas.betaal) return kas.betaal(o); boekingen.set(o.idem, o.centen); return { ok: true }; },
    terugZaak: async o => { if (kas.terug) return kas.terug(o); boekingen.set(o.idem, -o.centen); return { ok: true, terugCenten: o.centen }; },
    ontvangstZaak: () => kas.ontvangst };
  const m = maakModebezorg({ db: { data }, save() {}, crypto, bewerkCollectie: async (n, f) => f(data[n] || (data[n] = {})), dataDir: require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'mb-')),
    findSupplier: c => (c === 'W' ? winkel : null), accounts: {}, notify: (k, x) => gemeld.push(x), notifySupplier: (k, x) => gemeld.push(x),
    sseToCustomer() {}, sseToSupplier() {}, sseToOffice() {}, haversine: () => 1, etaMinutes: () => 1, leesUploadDataUrl() {}, payVan: () => pay, facturatieVan: () => null });
  const vraag = totaal => m.mbAanvraag('user-1', 'Codenaam', 'W', [{ apartId: 'a1' }], { adres: 'Straat 1', totaal });
  return { m, data, kas, boekingen, gemeld, winkel, vraag };
}

test('een geweigerde betaling laat niets achter: geen bezorging, geen bericht, het stuk is weer vrij', async () => {
  const w = wereld(); w.kas.betaal = () => ({ status: 402, error: 'Te weinig saldo.' });
  const r = await w.vraag(45);
  assert.equal(r.status, 402);
  assert.equal(w.data.modeBezorg.length, 0); assert.equal(w.gemeld.length, 0);
  assert.equal(w.data.retailApart[0].bezorgRef, undefined);
  w.kas.betaal = null;
  assert.equal((await w.vraag(45)).ok, true, 'opnieuw proberen kan');
});

test('een onzekere betaling blijft wachten en gaat met dezelfde sleutel verder', async () => {
  const w = wereld(); const sleutels = [];
  w.kas.betaal = o => { sleutels.push(o.idem); throw new Error('weg'); };
  assert.equal((await w.vraag(45)).status, 503);
  const b = w.data.modeBezorg[0];
  assert.equal(b.status, 'wacht-op-betaling');
  // ZAKT OP: zonder het OPEN-filter pakt de winkel een onbetaalde bezorging in
  assert.equal(w.m.mbWinkelOverzicht('W').open.length, 0);
  assert.equal(w.m.mbRoute('W').length, 0);
  assert.equal(w.m.mbNeem('W', b.ref, { name: 'K' }).status, 404);
  assert.equal((await w.m.mbCode('user-1', b.ref)).status, 409);
  w.kas.betaal = o => { sleutels.push(o.idem); return { ok: true }; };
  const r = await w.vraag(45);
  assert.equal(r.ok, true); assert.equal(r.bezorging.ref, b.ref);
  assert.deepEqual(sleutels, ['mode:' + b.ref, 'mode:' + b.ref]);
  assert.equal(w.data.modeBezorg.length, 1);
});

test('staat er na een weigering toch een ontvangst, dan blijft de bezorging staan', async () => {
  const w = wereld(); w.kas.betaal = () => ({ status: 409, error: 'Controle nodig.' }); w.kas.ontvangst = { ok: true };
  assert.equal((await w.vraag(45)).status, 409);
  assert.equal(w.data.modeBezorg.length, 1, 'geld dat misschien bewoog, verdwijnt niet uit beeld');
});

test('lukt de terugbetaling niet, dan is er geen retour; daarna wel, en maar een keer', async () => {
  const w = wereld(); const ref = (await w.vraag(45)).bezorging.ref;
  w.kas.terug = () => ({ status: 402, error: 'De zaak heeft te weinig saldo.' });
  // ZAKT OP: zonder `if (terug.error) return terug` is het stuk terug en het geld niet
  assert.equal((await w.m.mbRetour('W', ref, 'Past niet', {})).status, 402);
  assert.equal(w.data.modeBezorg[0].status, 'aangevraagd'); assert.equal(w.winkel.artikelen[0].varianten[0].voorraad, 0);
  w.kas.terug = null;
  const r = await w.m.mbRetour('W', ref, 'Past niet', {});
  assert.equal(r.terugCenten, 4500);
  assert.equal(w.data.modeBezorg[0].status, 'retour'); assert.equal(w.winkel.artikelen[0].varianten[0].voorraad, 1);
  assert.equal((await w.m.mbRetour('W', ref, 'Past niet', {})).status, 409);
});

test('is het account intussen weg, dan boekt niemand geld en hoort de winkel het', async () => {
  const w = wereld(); const ref = (await w.vraag(45)).bezorging.ref;
  w.m.mbVergeet('user-1');
  const r = await w.m.mbRetour('W', ref, 'Weg', {});
  assert.equal(r.ok, true); assert.equal(w.boekingen.has('mode-terug:' + ref), false);
  assert.ok(w.gemeld.some(x => /zelf regelen/.test(x.title)));
});
