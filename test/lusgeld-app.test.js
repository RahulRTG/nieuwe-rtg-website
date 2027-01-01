/* EEN BESTELLING OF RIT UIT DE APP WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL (nalezen van
   31 december 2026). De echte modules voor annuleren en navragen, met een nagemaakte RTG Pay.

   Draai los: node --test test/lusgeld-app.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const MIN = 60000, JA = { ok: true, betaaldCenten: 2400, bijgelegdCenten: 0 }, over = m => new Date(Date.now() - m * MIN).toISOString();

function wereld(rij = {}, soort = 'order') {
  const h = { bon: null, terug: [], post: [], uit: null, betaald: [], samen: null };
  const o = { ref: 'R1', supplierCode: 'Z', supplierName: 'Zaak', customerKey: 'k', customerCodename: 'VOS', status: 'wacht-op-betaling', paid: false, total: 24, quote: 24, at: over(1), poging: { at: over(1) }, items: [], from: 'A', ...rij };
  const pay = { ontvangstZaak: a => (h.vraag = a, h.bon), openZaakbetaling: () => h.samen, terugZaak: async a => { if (h.uit) return h.uit; h.terug.push([a.idem, a.centen]); return { ok: true, terugCenten: a.centen }; } };
  const db = { data: { orders: soort === 'order' ? [o] : [], rides: soort === 'ride' ? [o] : [], boekingen: [], events: [] } };
  const L = require('../server/kern/ervaring/leden/annuleren')({ db, save() {}, findSupplier: () => null, notify: (k, n) => h.post.push(n.body), notifySupplier() {}, sseToSupplier() {}, sseToOffice() {}, sseToCustomer() {},
    ticketsVoorSlot: () => [], orderMetRef: ref => db.data.orders.find(x => x.ref === ref), boekingMetRef: () => null, id: () => 'x', nu: () => new Date().toISOString(), payVan: () => pay });
  const betaal = async (sessie, b) => { h.betaald.push([sessie.key, sessie.account.codename, b.ref]); o.paid = true; o.status = 'nieuw'; delete o.poging; return { ok: true }; };
  const wegen = { order: betaal, ride: betaal };
  return Object.assign(h, { o, weg: () => L.annuleerItem({ key: 'k' }, soort, 'R1', {}), ronde: () => L.betaalNaloop.ronde(wegen), vertrek: () => L.betaalNaloop.vertrek('k', wegen), nodig: () => L.betaalNaloop.nodig(), onzeker: () => L.betaalNaloop.onzeker('k') });
}

for (const soort of ['order', 'ride']) {
  test(soort + ': betaald, antwoord weg, geannuleerd: het geld is meteen terug, een keer, en het is geen omzet', async () => {
    const h = wereld({}, soort); h.bon = JA; const r = await h.weg();
    assert.deepEqual([r.ok, r.terugbetaald, h.o.status, !!h.o.paid], [true, 24, 'geweigerd', false]);
    assert.equal(h.vraag.idem, (soort === 'ride' ? 'rit:' : 'order:') + 'R1');
    await h.ronde(); assert.deepEqual(h.terug, [['terug:R1', 2400]]); assert.equal(h.nodig(), false);
  });

  test(soort + ': de betaling blijkt pas na het annuleren', async () => {
    const h = wereld({}, soort), r = await h.weg();
    assert.deepEqual(h.onzeker(), [{ wat: 'uw ' + (soort === 'ride' ? 'rit' : 'bestelling') + ' bij Zaak' }], 'wie nu zijn account wist hoort dit');
    assert.equal(r.terugbetaald, 0); assert.match(r.let, /geen bevestiging.*vanzelf terug/);
    await h.ronde(); assert.equal(h.terug.length, 0);
    h.bon = JA; await h.ronde(); await h.ronde();
    assert.equal(h.terug.length, 1); assert.match(h.post.join(), /ging niet door\. € 24,00 staat weer/);
  });
}

test('de zaak heeft te weinig saldo: annuleren lukt en de ronde geeft het later terug', async () => {
  const h = wereld(); h.bon = JA; h.uit = { status: 402, error: 'Te weinig saldo.' };
  const r = await h.weg(); assert.equal(r.ok, true); assert.match(r.let, /gaat vanzelf terug/); assert.equal(h.o.status, 'geweigerd');
  await h.ronde(); h.uit = null; await h.ronde(); await h.ronde(); assert.equal(h.terug.length, 1);
});

test('de zaak weigerde een bestelling die achteraf betaald zou worden: ook dat geld komt terug', async () => {
  const h = wereld({ status: 'geweigerd', betaalMoment: 'achteraf' }); h.bon = JA; await h.ronde(); assert.equal(h.terug.length, 1);
});

test('net besteld en betaald: de ronde maakt de betaling af langs de weg van het lid; na een half uur gaat het geld terug', async () => {
  const net = wereld({ at: over(5), poging: { at: over(5) } }); net.bon = JA; await net.ronde();
  assert.deepEqual([net.betaald, net.terug], [[['k', 'VOS', 'R1']], []]);
  const bezig = wereld(); bezig.bon = JA; await bezig.ronde(); assert.deepEqual(bezig.betaald, [], 'binnen twee minuten is het lid er misschien zelf nog mee bezig');
  const oud = wereld({ at: over(40), poging: { at: over(40) } }); oud.bon = JA; await oud.ronde();
  assert.deepEqual([oud.betaald, oud.o.status, oud.terug.length], [[], 'geweigerd', 1]);
});

test('zonder bewijs verandert de ronde niets, en een fout bewijs is geen bewijs', async () => {
  for (const bon of [null, { status: 409, code: 'BETAALBEWIJS_CONFLICT' }]) {
    const h = wereld({ at: over(90), poging: { at: over(90) } }); h.bon = bon; await h.ronde();
    assert.deepEqual([h.o.status, h.terug, h.betaald], ['wacht-op-betaling', [], []]);
  }
});

test('een bon uit een gezamenlijke rekening die misschien al betaald is, kan niet los weg', async () => {
  const h = wereld({ status: 'nieuw', betaalMoment: 'achteraf', poging: undefined }); h.samen = { regels: [{ ref: 'R1' }] };
  assert.equal((await h.weg()).status, 409); assert.equal(h.o.status, 'nieuw');
  h.samen = { regels: [{ ref: 'R2' }] }; assert.equal((await h.weg()).ok, true);
});

test('het lid wist zijn account: het geld is terug voor de rekening weg is', async () => {
  const h = wereld(); h.bon = JA; await h.vertrek(); assert.deepEqual([h.terug.length, h.o.status, h.o.poging], [1, 'geweigerd', undefined]);
});

test('de server viel uit na de betaling: ook zonder merk maakt de ronde haar af', async () => {
  const h = wereld({ at: over(5), poging: undefined }); assert.equal(h.nodig(), false);
  h.bon = JA; await h.ronde(); assert.deepEqual([h.betaald.length, h.terug.length], [1, 0]);
  const dood = wereld({ status: 'geweigerd', poging: undefined }); dood.bon = JA; await dood.ronde();
  assert.deepEqual(dood.terug, [], 'een oude gestopte rij zonder merk kan al zijn terugbetaald');
});

test('het merk blijft alleen achter als er geen ja of nee kwam', async () => {
  const o = { ref: 'R1', supplierCode: 'Z', customerKey: 'k', status: 'wacht-op-betaling', at: over(1), total: 5, items: [] };
  for (const [uit, open] of [[{ status: 402, error: 'x' }, false], [{ status: 503, error: 'x' }, true], [null, true]]) {
    delete o.poging; let zag;
    const ctx = { db: { data: {} }, store: 'json', orderMetRef: () => o, liveCodename: () => 'VOS', fooiUit: () => 0, pasTegoedToe: () => 0, herstelTegoed() {}, save() {}, findSupplier: () => null, factuurVoorLid: async () => ({}), keuken: {},
      notifySupplier() {}, sseToSupplier() {}, sseToOffice() {}, pay: { ontvangstZaak: () => null, betaalZaak: async () => { zag = !!o.poging; if (!uit) throw new Error('weg'); return uit; } } };
    const { betaalOrderVoor } = require('../server/kern/lidacties/betalen')(ctx);
    await betaalOrderVoor({ key: 'k' }, { ref: 'R1' }).catch(() => {});
    assert.deepEqual([zag, !!o.poging], [false, open], JSON.stringify(uit));
  }
});

test('wissen met een onbevestigde betaling: elk domein telt mee, en kan er een niets zeggen dan staat dat er', () => {
  const niets = () => [], kern = { liveCodename: () => 'VOS', podiumEvenement: { onzeker: niets }, mall: { winkelOrders: { onzeker: k => [{ wat: '1× Vaas van ' + k }] } }, modebezorgLid: { mbGeld: { onzeker: niets } },
    ervaringLid: { tafelHerstel: { geld: { onzeker: () => [{ wat: 'uw tafel bij Zaak', tekort: true }] } }, betaalNaloop: { onzeker: niets } }, mobiliteitKlok: { ritNaloop: { onzeker: niets } },
    rtfos: { winkel: { naloop: { onzeker: c => (c === 'VOS' ? [{ wat: 'Mok' }] : []) } } }, thuis: { thuisGeldBijWissen: () => null } };
  const zeg = () => require('../server/opzet/geldbijwissen')(kern)({ key: 'k' });
  assert.match(zeg(), /nog niet bevestigd voor: 1× Vaas van k, Mok\. .*nog geld terug voor: uw tafel bij Zaak\./); assert.doesNotMatch(zeg(), /niet alles nakijken/);
  kern.mall.winkelOrders.onzeker = kern.rtfos.winkel.naloop.onzeker = kern.ervaringLid.tafelHerstel.geld.onzeker = niets; assert.equal(zeg(), null, 'niets open is geen vraag');
  kern.modebezorgLid.mbGeld.onzeker = () => { throw new Error('weg'); }; assert.match(zeg(), /niet alles nakijken/);
});
