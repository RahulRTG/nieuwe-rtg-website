/* GELD ROND EEN TAFEL OF EEN RIT DAT TUSSEN TWEE STAPPEN VIEL (nalezen van 31 december 2026).
   Een kassa die nog bezig is, een antwoord dat wegviel, een tafel met nieuwe gasten, een rit
   die van vervoerder wisselt. Met de echte modules en een nagemaakte RTG Pay.

   Draai los: node --test test/lusgeld-herstel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const klok = require('../server/lib/klok');
const { huis } = require('./lib/commissiehuis');
const maakGeld = require('../server/kern/ervaring/tafel-aanbetaling');

const MIN = 60000;
function tafels(t) {
  const h = { ms: klok.nu(), rijen: [], terug: [], bewijs: new Set(), wacht: [], betaal: async () => ({ ok: true }) };
  t.mock.method(klok, 'nu', () => h.ms); t.mock.method(klok, 'datum', () => new Date(h.ms));
  const pay = { ontvangstZaak: a => (h.bewijs.has(a.ref) ? { ok: true } : null), kasZonderBon: () => h.wacht.map(bon => ({ bon })),
    betaalZaak: a => h.betaal(a), terugZaak: async a => { h.terug.push([a.ref, a.centen]); return { ok: true, terugCenten: a.centen }; } };
  h.geld = maakGeld({ reserveringen: () => h.rijen, save() {}, notify() {}, notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {},
    payVan: () => pay, codenaamVan: () => 'VOS', zaakVan: () => ({ code: 'Z', settings: {} }) }, { antwoordTot: () => null, naBetaling() {} });
  h.gast = (id, meer = {}) => { const at = new Date(h.ms).toISOString();
    const r = { id, supplierCode: 'Z', customerKey: 'k-' + id, customerCodename: 'VOS', status: 'aangekomen', tafel: 'T1', datum: at.slice(0, 10), tijd: '23:59',
      aanbetaling: { centen: 2000, betaaldAt: at, codenaam: 'VOS' }, ...meer }; h.rijen.push(r); return r; };
  h.ronde = async () => { h.geld.loopGeldNa(); await h.geld.werkTerugAf(); };
  return h;
}

test('een kassa die nog bezig is: de aanbetaling gaat niet ook nog terug', async t => {
  const h = tafels(t), r = h.gast('A');
  assert.equal(h.geld.pakTegoed('Z', 'T1', 5000, 'bon1').centen, 2000);
  h.wacht = ['bon1']; r.status = 'afgerond';          // de zaak meldt "vertrokken" voor de bon er is
  await h.ronde(); assert.deepEqual(h.terug, [], 'binnen twee minuten');
  h.ms += 5 * MIN;
  await h.ronde(); assert.deepEqual(h.terug, [], 'RTG Pay kent de betaling van de rest nog');
  assert.equal(h.geld.pakTegoed('Z', 'T1', 5000, 'bon2').weigering.code, 'TAFEL_WORDT_AFGEREKEND', 'een andere kassa rekent er niet overheen');
  assert.equal(h.geld.pakTegoed('Z', 'T1', 5000, 'bon1').centen, 2000, 'een herhaling vraagt dezelfde rest');
  let bonnen = []; await h.geld.bijBon({ lijst: () => bonnen, zet: l => { bonnen = l; } }, { id: 'bon1', room: 'T1', voorafDeel: { centen: 2000, id: 'v1', bon: 'X' } }, false);
  await h.ronde();
  assert.deepEqual([h.terug, r.aanbetaling.verrekend.centen, bonnen.length], [[], 2000, 1]);
});

test('kwam er nooit een bon, dan gaat de aanbetaling precies een keer terug', async t => {
  const h = tafels(t), r = h.gast('A');
  h.geld.pakTegoed('Z', 'T1', 5000, 'bon1'); h.wacht = ['bon1']; r.status = 'afgerond'; h.ms += 11 * MIN;
  await h.ronde(); assert.deepEqual(h.terug, []);
  h.wacht = [];                                         // RTG Pay: er is niet betaald
  await h.ronde(); await h.ronde();
  assert.deepEqual([h.terug, r.aanbetaling.verrekend], [[['A', 2000]], undefined]);
});

test('het antwoord van de betaling viel weg en de gast annuleert: het geld komt terug, ook als het later binnenkomt', async t => {
  const h = tafels(t), wacht = { status: 'wacht-op-betaling', tafel: null }, nieuw = () => ({ centen: 2000, betaalTot: new Date(h.ms + 15 * MIN).toISOString() });
  h.betaal = async () => { throw new Error('weg'); };
  const a = h.gast('A', { ...wacht, aanbetaling: nieuw() }), b = h.gast('B', { ...wacht, aanbetaling: nieuw() }), c = h.gast('C', { ...wacht, aanbetaling: nieuw() });
  for (const r of [a, b]) assert.equal((await h.geld.betaalTafel(r.customerKey, r.id, 2000)).status, 503);
  h.bewijs.add('A');
  for (const r of [a, b, c]) { h.geld.naAfzegging(r); r.status = 'geannuleerd'; }
  await h.ronde();
  assert.deepEqual(h.terug, [['A', 2000]]);
  assert.match(h.geld.voorGast(b).aanbetaling.uitleg, /Is er toch iets afgeschreven, dan gaat dat vanzelf terug/);
  assert.match(h.geld.voorGast(c).aanbetaling.uitleg, /Er is niets afgeschreven/, 'wie nooit betaalde, leest dat ook');
  h.bewijs.add('B'); await h.ronde(); await h.ronde();
  assert.deepEqual(h.terug, [['A', 2000], ['B', 2000]]);
});

test('de tafel komt vrij: de aanbetaling van de vorige gast betaalt nooit de rekening van de volgende', async t => {
  const h = tafels(t); h.gast('A'); h.gast('C', { tafel: 'T2' });
  assert.deepEqual(h.geld.tafelVerlaten('Z', 'T1'), ['A']);
  const b = h.gast('B', { aangekomenAt: new Date(h.ms + MIN).toISOString() });
  assert.equal(h.geld.tegoed('Z', 'T1'), 2000, 'alleen van wie er nu zit');
  assert.deepEqual(h.geld.tafelVerlaten('Z', 'T1', { voor: new Date(h.ms).toISOString() }), [], 'een late bon van de vorige gast raakt de nieuwe niet');
  await h.ronde(); assert.deepEqual(h.terug, [['A', 2000]]);
  assert.equal(b.aanbetaling.terug, undefined);
});

/* ---- ritten ---- */
const A = require('../server/kern/mobiliteit/ritafspraak');
const AF = { annuleerCenten: 500, noshowCenten: 800, termijnMin: 60 };
function ritten(o, w = null) {
  const ctx = { nu: () => new Date(klok.nu()).toISOString(), save() {}, schoon: x => x, logActivity() {}, sseToOffice() {}, sseToCustomer() {}, notify() {}, notifySupplier() {},
    opslag: { lees: () => [o], bak: () => [o], vreemd: { leveranciers: () => [{ code: 'NIEUW', name: 'Nieuw' }] } }, findSupplier: c => ({ code: c, name: c }),
    codenaamVan: () => 'ALFA', opdrachtMet: ref => (ref === o.ref ? o : null), opdrachtBeeld: x => x, ritRoute: () => 'A naar B', vervoerderHoort() {}, reizigerHoort(x, s, tekst) { ctx.las = tekst; },
    facturatieVan: () => w && w.facturatie, pay: { ontvangstZaak: () => ({ ok: true }) } };
  for (const deel of ['ritgeld', 'ritfactuur', 'ritkosten', 'voortgang', 'dispatch-acties']) Object.assign(ctx, require('../server/kern/mobiliteit/' + deel)(ctx));
  return ctx;
}
const om = m => new Date(klok.nu() + m * MIN).toISOString();

test('een overgeboekte rit draagt de tijden van de vorige vervoerder niet mee', () => {
  const o = { ref: 'R', status: 'aangekomen', vervoerder: 'OUD', reiziger: 'k', prijs: 4000, gemaakt: om(-90), vertrekWens: om(-10), geaccepteerdAt: om(-80), aangekomenAt: om(-15), ritAfspraak: AF };
  const ctx = ritten(o);
  assert.equal(ctx.dispatchOverboek('OUD', 'x', { ref: 'R', naar: 'NIEUW' }).ok, true);
  o.ritAfspraak = AF; ctx.opdrachtNaar('R', 'geaccepteerd', 'chauffeur');
  assert.equal(A.annuleerCenten(o, klok.nu() + 6 * MIN), 0, 'de nieuwe vervoerder is te laat, dus annuleren kost niets');
  assert.equal(A.noShow({ ...o, status: 'aangekomen', aangekomenAt: om(5) }, klok.nu() + 20 * MIN).centen, 0);
});

test('sloeg de chauffeur het aannemen over, dan telt de aanvraag: te laat blijft te laat', () => {
  const o = { status: 'aangekomen', gemaakt: om(-90), aangekomenAt: om(-10), ritAfspraak: AF };
  assert.equal(A.noShow(o, klok.nu()).centen, 0);
  assert.equal(A.noShow({ ...o, gemaakt: om(-30) }, klok.nu()).centen, 800, 'op tijd gekomen blijft op tijd');
});

test('RTG Pay vindt de betaling later terug: de rit krijgt alsnog een factuur, en precies een', async () => {
  const w = huis(), oud = om(-30);
  const o = { ref: 'M9', status: 'voltooid', vervoerder: 'Z', reiziger: 'k', reizigerCodenaam: 'ALFA', prijs: 2500, ritPoging: { codenaam: 'ALFA', at: oud } };
  const ctx = ritten(o, w); w.db.data.mobOpdrachten = [o];
  assert.equal(ctx.opdrachtNaar('M9', 'afgerekend', 'chauffeur').ok, true);
  assert.equal(o.afgerekend.weg, 'rtg-pay'); assert.match(ctx.las, /Uw factuur komt bij Betalen te staan/);
  assert.equal(await ctx.ritFactuurRonde(), 1); assert.equal(await ctx.ritFactuurRonde(), 0);
  const f = w.db.data.facturen;
  assert.deepEqual([f.length, f[0].totaal, f[0].ref, f[0].betaald, f[0].koper.key], [1, 25, 'M9', true, 'k']);
  assert.equal(w.db.data.mobOpdrachten[0].ritBetaling.factuur, f[0].nummer);
  delete w.db.data.mobOpdrachten[0].ritBetaling.factuur;      // de gewone weg maakte de factuur al
  assert.equal(await ctx.ritFactuurRonde(), 0); assert.equal(w.db.data.facturen.length, 1);
});
