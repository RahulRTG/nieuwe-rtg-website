/* TWEE HANDELINGEN DOOR ELKAAR ROND EEN BETALING UIT DE APP (herlezen van 31 december 2026).
   Terwijl het geld beweegt, annuleert het lid, weigert de zaak of begint de keuken. De echte
   betaalnaad, annulering en ronde, met een nagemaakte RTG Pay die de ontvangst bewaart.

   Draai los: node --test test/lusgeld-kruising.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const over = m => new Date(Date.now() - m * 60000).toISOString();
const SESSIE = { key: 'k', tier: 'rtg', account: { codename: 'VOS' } };

function wereld(soort, rij = {}) {
  const h = { lid: 0, zaak: 0, post: [], onderweg: async () => {}, naGeld: async () => {} };
  const o = { ref: 'R1', supplierCode: 'Z', supplierName: 'Zaak', customerKey: 'k', customerCodename: 'VOS', status: 'wacht-op-betaling', paid: false,
    total: 24, quote: 24, at: over(5), items: [], from: 'A', passengers: 1, ...rij };
  const data = { orders: soort === 'order' ? [o] : [], rides: soort === 'ride' ? [o] : [], boekingen: [], events: [], punten: {}, payIdem: {}, payIdemAfdruk: {}, payBoekingen: [] };
  const db = { data }, lijst = () => (soort === 'order' ? data.orders : data.rides), rijNu = () => lijst()[0];
  const sleutel = a => 'zaakbetaling:' + a.codenaam + ':' + a.idem;
  const pay = {
    ontvangstZaak: (a, w) => (w || data).payIdem[sleutel(a)] || null,
    openZaakbetaling: () => null,
    betaalZaak: async (a, { afhandeling } = {}) => {
      if (data.payIdem[sleutel(a)]) return { ...data.payIdem[sleutel(a)], herhaald: true };
      await h.onderweg();
      h.lid -= a.centen; h.zaak += a.centen;
      data.payIdem[sleutel(a)] = { ok: true, betaaldCenten: a.centen, bijgelegdCenten: 0, afhandeling };
      await h.naGeld();
      return { ...data.payIdem[sleutel(a)] };
    },
    terugZaak: async a => { if (!h.terug) { h.terug = a.idem; h.lid += a.centen; h.zaak -= a.centen; } return { ok: true, terugCenten: a.centen }; }
  };
  const niets = () => {}, meld = Object.assign((k, n) => h.post.push(n.body), {});
  const L = require('../server/kern/ervaring/leden/annuleren')({ db, save: niets, findSupplier: () => null, notify: meld, notifySupplier: niets, sseToSupplier: niets, sseToOffice: niets, sseToCustomer: niets,
    ticketsVoorSlot: () => [], orderMetRef: ref => data.orders.find(x => x.ref === ref), boekingMetRef: () => null, id: () => 'x', nu: () => new Date().toISOString(), payVan: () => pay });
  const ctx = { db, store: 'json', pay, orderMetRef: ref => data.orders.find(x => x.ref === ref), liveCodename: () => 'VOS', fooiUit: () => 0, pasTegoedToe: () => 0, herstelTegoed: niets, save: niets,
    findSupplier: () => null, factuurVoorLid: async () => ({}), keuken: { boekVerkoopAf: niets }, notifySupplier: niets, sseToSupplier: niets, sseToOffice: niets, pushLive: niets,
    bewerkCollectie: async (beschrijving, werk) => werk(data) };
  const betaal = soort === 'order' ? require('../server/kern/lidacties/betalen')(ctx).betaalOrderVoor
    : require('../server/kern/lidacties/ritbetalen')(ctx, { ritten: () => data.rides }).betaalRitVoor;
  const wegen = { order: betaal, ride: betaal };
  return Object.assign(h, { rij: rijNu, betaal: () => betaal(SESSIE, { ref: 'R1' }), annuleer: () => L.annuleerItem({ key: 'k' }, soort, 'R1', {}),
    weiger: async () => { rijNu().status = 'geweigerd'; return L.annuleerItem({ key: null }, 'onbetaald-geweigerd', 'R1', { zaak: 'Z', soort }); },
    ronde: () => L.betaalNaloop.ronde(wegen), nodig: () => L.betaalNaloop.nodig(), vertrek: () => L.betaalNaloop.vertrek('k', wegen) });
}

for (const soort of ['order', 'ride']) {
  test(soort + ': het lid annuleert terwijl zijn betaling loopt: het geld komt terug, een keer', async () => {
    const h = wereld(soort); h.onderweg = h.annuleer;
    const r = await h.betaal();
    assert.equal(r.status, 409); assert.match(r.error, /intussen gestopt.*vanzelf terug/);
    assert.deepEqual([h.lid, h.zaak, h.nodig()], [-2400, 2400, true]);
    await h.ronde(); await h.ronde();
    assert.deepEqual([h.lid, h.zaak, h.nodig(), h.rij().status, !!h.rij().paid], [0, 0, false, 'geweigerd', false]);
    assert.match(h.post.join(), /ging niet door\. € 24,00 staat weer/);
  });

  test(soort + ': de zaak weigert terwijl de betaling van achteraf loopt: het geld komt terug', async () => {
    const h = wereld(soort, { status: soort === 'order' ? 'nieuw' : 'aangevraagd', betaalMoment: 'achteraf' }); h.onderweg = h.weiger;
    assert.equal((await h.betaal()).status, 409); await h.ronde();
    assert.deepEqual([h.lid, h.zaak, h.nodig()], [0, 0, false]);
  });

  test(soort + ': betaald, antwoord weg zonder merk, en dan weigert de zaak: meteen terug en het lid hoort het', async () => {
    const h = wereld(soort, { status: soort === 'order' ? 'nieuw' : 'aangevraagd', betaalMoment: 'achteraf' }); h.naGeld = async () => { throw new Error('weg'); };
    await h.betaal().catch(() => {});
    assert.deepEqual([h.zaak, h.rij().poging], [2400, undefined], 'RTG Pay kent haar al, dus er staat geen merk');
    await h.weiger();
    assert.deepEqual([h.lid, h.zaak, h.nodig()], [0, 0, false]); assert.match(h.post.join(), /staat weer op uw RTG-saldo/);
  });

  test(soort + ': de zaak ging al verder terwijl het antwoord onderweg was: de betaling geldt en de stand blijft', async () => {
    const verder = soort === 'order' ? 'in bereiding' : 'onderweg';
    const direct = wereld(soort, { status: 'nieuw', betaalMoment: 'achteraf' }); direct.onderweg = async () => { direct.rij().status = verder; };
    assert.equal((await direct.betaal()).ok, true); assert.deepEqual([direct.rij().paid, direct.rij().status, direct.zaak], [true, verder, 2400]);
    for (const weg of ['ronde', 'vertrek']) {
      const h = wereld(soort, { status: 'nieuw', betaalMoment: 'achteraf' }); h.naGeld = async () => { throw new Error('weg'); };
      await h.betaal().catch(() => {}); h.rij().status = verder; await h[weg]();
      assert.deepEqual([h.rij().paid, h.rij().status, h.lid, h.nodig()], [true, verder, -2400, false], weg);
    }
  });
}

test('een ander bedrag blijft een conflict: alleen de stand mag zijn veranderd', async () => {
  const h = wereld('order', { status: 'nieuw', betaalMoment: 'achteraf' }); h.onderweg = async () => { h.rij().total = 30; };
  const r = await h.betaal(); assert.equal(r.code, 'BETAALBEWIJS_CONFLICT'); assert.equal(h.rij().paid, false);
});

test('wie nooit betaalde: annuleren of weigeren laat geen werk achter', async () => {
  const a = wereld('order'); await a.annuleer(); const b = wereld('order', { status: 'nieuw' }); await b.weiger();
  assert.deepEqual([a.nodig(), b.nodig(), a.lid, b.lid], [false, false, 0, 0]);
});
