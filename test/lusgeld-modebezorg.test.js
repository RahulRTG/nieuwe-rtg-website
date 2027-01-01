/* EEN MODEBEZORGING EN EEN TAFEL WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL (nalezen van
   31 december 2026). Het lid had betaald, de winkel zag niets, en niemand vroeg het na.

   Draai los: node --test test/lusgeld-modebezorg.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { maakModebezorg } = require('../server/kern/modebezorg');

function wereld(t) {
  const winkel = { code: 'W', name: 'Winkel', type: 'retail', modebezorg: { aan: true, kosten: 5, gratisVanaf: 500, waardegrensId: 500 }, artikelen: [] };
  const data = { modeBezorg: [], retailApart: [{ id: 'a1', key: 'k', supplierCode: 'W', status: 'apart', vsku: 'v1', artikelNaam: 'Jas', price: 40 }] };
  const h = { data, bon: null, terug: [], lid: [], winkel: [], pay: true, in: async () => { throw new Error('weg'); } };
  const pay = { betaalZaak: o => h.in(o), ontvangstZaak: () => h.bon, terugZaak: async o => { h.terug.push([o.idem, o.centen]); return { ok: true, terugCenten: o.centen }; } };
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbl-')); t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  h.m = maakModebezorg({ db: { data }, save() {}, crypto, bewerkCollectie: async (n, f) => f(data[n] || (data[n] = {})), dataDir,
    findSupplier: c => (c === 'W' ? winkel : null), accounts: {}, notify: (k, x) => h.lid.push(x.body), notifySupplier: (k, x) => h.winkel.push(x.title),
    sseToCustomer() {}, sseToSupplier() {}, sseToOffice() {}, haversine: () => 1, etaMinutes: () => 1, leesUploadDataUrl() {}, payVan: () => (h.pay ? pay : null), facturatieVan: () => null });
  h.vraag = () => h.m.mbAanvraag('k', 'Codenaam', 'W', [{ apartId: 'a1' }], { adres: 'Straat 1', totaal: 45 });
  h.rij = () => data.modeBezorg[0];
  return h;
}
const JA = { ok: true };

test('de betaling lukte maar het lid komt niet terug: de uurronde maakt de bezorging af', async t => {
  const h = wereld(t); await h.vraag(); await h.m.mbGeld.verloop(); assert.equal(h.rij().status, 'wacht-op-betaling');
  h.bon = JA; h.in = async () => JA; await h.m.mbGeld.verloop(); await h.m.mbGeld.verloop();
  assert.equal(h.rij().status, 'aangevraagd'); assert.equal(h.m.mbWinkelOverzicht('W').open.length, 1);
  assert.deepEqual([h.winkel.length, h.lid.length, h.terug], [1, 1, []]);
});

test('ligt het stuk er niet meer, dan stopt de bezorging en komt het geld een keer terug', async t => {
  const h = wereld(t); await h.vraag(); h.data.retailApart[0].status = 'vervallen'; h.bon = JA;
  await h.m.mbGeld.verloop(); await h.m.mbGeld.verloop();
  assert.deepEqual([h.rij().status, h.terug], ['geannuleerd', [['mode-terug:' + h.rij().ref, 4500]]]);
});

test('het lid wist zijn account: het geld is terug voor zijn rekening weg is', async t => {
  const h = wereld(t); await h.vraag(); assert.equal(h.m.mbGeld.onzeker('k').length, 1); h.bon = JA; assert.deepEqual(h.m.mbGeld.onzeker('k'), []); await h.m.mbGeld.vertrek('k'); h.m.mbVergeet('k');
  assert.deepEqual([h.rij().status, h.terug.length, h.data.retailApart[0].bezorgRef], ['geannuleerd', 1, undefined]);
});

test('RTG Pay valt weg na een onzekere poging: de bezorging blijft staan en niemand leest "niets afgeschreven"', async t => {
  const h = wereld(t); await h.vraag(); h.pay = false; const r = await h.vraag();
  assert.equal(r.status, 503); assert.doesNotMatch(r.error, /niets afgeschreven/); assert.equal(h.data.modeBezorg.length, 1);
});

test('een gast die zijn account wist: een tafel die op betaling wacht stopt, en betaald geld gaat eerst terug', async () => {
  let bon = null; const terug = [], rij = { id: 'A', supplierCode: 'Z', customerKey: 'k', customerCodename: 'VOS', status: 'wacht-op-betaling', datum: '2099-01-01', tijd: '20:00',
    aanbetaling: { centen: 2000, betaalTot: '2099-01-01T00:00:00.000Z' } };
  const pay = { betaalZaak: async () => { throw new Error('weg'); }, ontvangstZaak: () => bon, terugZaak: async a => { terug.push([a.ref, a.centen]); return { ok: true, terugCenten: a.centen }; } };
  const geld = require('../server/kern/ervaring/tafel-aanbetaling')({ reserveringen: () => [rij], save() {}, notify() {}, notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {},
    payVan: () => pay, codenaamVan: () => 'VOS', zaakVan: () => ({ code: 'Z', settings: {} }) }, { antwoordTot: () => null, naBetaling() {} });
  assert.equal((await geld.betaalTafel('k', 'A', 2000)).status, 503);
  assert.equal(geld.onzeker('k').length, 1); bon = JA; assert.deepEqual(geld.onzeker('k'), []);
  await geld.vertrek('k'); await geld.vertrek('k');
  assert.deepEqual([rij.status, terug], ['geannuleerd', [['A', 2000]]]);
});

test('een tafel met een onbevestigde betaling heet niet "nog niet betaald"', () => {
  const { beeld } = require('../server/kern/reservering/aanbetaling'), over = new Date(Date.now() + 600000).toISOString();
  const r = { supplierCode: 'Z', status: 'wacht-op-betaling', datum: '2099-01-01', tijd: '20:00', aanbetaling: { centen: 2000, betaalTot: over, poging: { at: over } } };
  const b = beeld(r, {}); assert.equal(b.onzeker, true); assert.match(b.uitleg, /nog niet bevestigd/); assert.doesNotMatch(b.uitleg, /Nog niet betaald/);
  delete r.aanbetaling.poging; assert.equal(beeld(r, {}).onzeker, false); assert.match(beeld(r, {}).uitleg, /Nog niet betaald/);
});

test('een tafel kort van tevoren: na het ja van de zaak blijft het geld bij haar, en de gast leest dat vooraf', () => {
  const R = require('../server/kern/reservering/aanbetaling'), zaak = { settings: { aanbetalingCenten: 1000 } }, begin = Date.now() + 3 * 3600000, z = require('../server/kern/tijdzone');
  const rij = (status, a) => ({ status, lastMinute: true, datum: z.datumIn(new Date(begin)), tijd: z.hhmmIn(new Date(begin)), aanbetaling: { centen: 2000, betaaldAt: 'x', ...a } });
  assert.match(R.voorwaarden(zaak, 2, true), /voordat de zaak ja zegt, dan krijgt u alles terug\..*later of komt u niet, dan houdt de zaak het bedrag/);
  assert.equal(R.opTijd(rij('aangevraagd', { vastNaJa: true }), zaak), true); assert.equal(R.opTijd(rij('bevestigd', { vastNaJa: true }), zaak), false);
  assert.equal(R.opTijd(rij('bevestigd'), zaak), true, 'wie eerder reserveerde houdt wat er toen stond');
  assert.match(R.beeld(rij('bevestigd', { vastNaJa: true }), zaak).uitleg, /Bij annuleren houdt de zaak dit bedrag/);
});
