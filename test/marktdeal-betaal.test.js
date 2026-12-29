/* Een markt-deal is pas betaald als de betaling definitief is
   (server/kern/markt/handel/dealbetaal.js).

   dealBetaal riep de betaalnaad rechtstreeks aan en zette elke uitkomst die
   geen "betaald" was en geen clientSecret droeg OP BETAALD: een geweigerde,
   hangende of teruggeboekte betaling werd "Betaald via Apple Pay", de
   advertentie "verkocht", en de verkoper kreeg bericht dat hij kon leveren. Nu
   loopt het via de betaalwaarheid (soort markt-deal), en een afhandelaar zet de
   deal precies een keer op betaald, ook als de bevestiging later binnenkomt.
   Hier met de echte betaalwaarheid en een rail die de proef bestuurt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const maakDeal = require('../server/kern/markt/handel/deal');
const maakBetaalWaarheid = require('../server/kern/betaalwaarheid');

const KOPER = { soort: 'lid', id: 'k1', naam: 'Koper' };
const VERKOPER = { soort: 'lid', id: 'v1', naam: 'Verkoper' };

function wereld(stand) {
  const data = {};
  const rail = { stand, gemaakt: 0 };
  const betaal = {
    maakBetaling: async (o) => { rail.gemaakt++; return { id: 'p-' + o.referentie, status: rail.stand, aanbieder: 'simulatie', bedrag: o.bedrag, valuta: 'eur' }; },
    haalBetaling: async (a, id) => ({ id, status: rail.stand, aanbieder: 'simulatie' })
  };
  const betaalWaarheid = maakBetaalWaarheid({ d: () => data, save: () => {}, crypto, betaal });
  const ad = { id: 'ad1', titel: 'Fiets', prijs: 120, status: 'actief' };
  const markt = { chats: {} };
  const pk = (p) => (p && p.soort ? p.soort + '|' + p.id : '');
  const cid = 'ad1:' + pk(KOPER);
  markt.chats[cid] = { adId: 'ad1', adTitel: 'Fiets', koper: KOPER, verkoper: VERKOPER, berichten: [], at: 'x',
    deal: { bedrag: 120, status: 'samen', samen: true, gedeeld: {}, betaald: false,
      factuur: { nummer: 'SAL-2026-000001', bedrag: 120 } } };
  const seinen = [];
  const d = maakDeal({ db: { data }, save: () => {}, crypto, schoon: (v) => String(v || ''), notify: () => {}, betaal, betaalWaarheid,
    store: () => markt, nu: () => new Date().toISOString(), pk, vind: (id) => (id === 'ad1' ? ad : null),
    chatId: (a, k) => a + ':' + k, sein: (wie, m) => seinen.push({ wie: pk(wie), m }), SAMEN_VERS_MS: 60000 });
  return { d, cid, chat: markt.chats[cid], ad, seinen, rail, betaalWaarheid };
}
const naarVerkoper = (w) => w.seinen.filter((s) => s.wie === 'lid|v1' && /Betaald/.test(s.m.title));

for (const stand of ['geweigerd', 'teruggeboekt']) {
  test('een ' + stand + ' betaling zet de deal niet op betaald, de advertentie niet op verkocht, en meldt de verkoper niets', async () => {
    const w = wereld(stand);
    const r = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
    assert.equal(r.status, 402, JSON.stringify(r));
    assert.match(r.error, /niet gelukt/);
    assert.equal(w.chat.deal.betaald, false);
    assert.notEqual(w.ad.status, 'verkocht');
    assert.equal(naarVerkoper(w).length, 0);
    assert.ok(!w.chat.berichten.some((b) => /Betaald via/.test(b.tekst)));
  });
}

test('een betaling die nog loopt, wacht: niet betaald en de verkoper levert nog niet', async () => {
  const w = wereld('open');
  const r = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  assert.equal(r.status, 402);
  assert.match(r.error, /wacht op bevestiging/);
  assert.equal(w.chat.deal.betaald, false);
  assert.equal(naarVerkoper(w).length, 0);
});

test('een bevestigde betaling zet de deal precies een keer op betaald, ook als de bevestiging later komt', async () => {
  const w = wereld('open');
  const r = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  w.rail.stand = 'betaald';
  const melding = { eventId: 'e1', aanbieder: 'simulatie', providerId: 'p-' + r.betalingId, referentie: r.betalingId, status: 'betaald', bedrag: 12000, valuta: 'eur' };
  await w.betaalWaarheid.providerMelding(melding);
  await w.betaalWaarheid.providerMelding(Object.assign({}, melding, { eventId: 'e2' }));
  assert.equal(w.chat.deal.betaald, true);
  assert.equal(w.ad.status, 'verkocht');
  assert.equal(naarVerkoper(w).length, 1, 'de verkoper hoort het een keer');
  assert.equal(w.chat.berichten.filter((b) => /Betaald via/.test(b.tekst)).length, 1);
});

test('meteen betaald: betaald, en nog eens betalen kan niet en kost niets', async () => {
  const w = wereld('betaald');
  const r = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.betaald, true);
  assert.equal(w.chat.deal.betaald, true);
  const nog = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  assert.equal(nog.status, 409);
  assert.equal(w.rail.gemaakt, 1);
  assert.equal(naarVerkoper(w).length, 1);
});

test('chat en deal werken met een onveranderlijke context zonder database- of providerobject', () => {
  const chats = {};
  const ad = { id: 'fiets', titel: 'Fiets', prijs: 120, verkoper: VERKOPER };
  const markt = () => ({ chats, geblokkeerd: {} });
  const ctx = Object.freeze({ save: () => {}, store: markt, kijk: markt,
    nu: () => '2026-10-20T10:00:00Z', clip: (v, n) => String(v || '').slice(0, n),
    pk: p => p.soort + '|' + p.id, vind: id => id === ad.id ? ad : null,
    zichtbaar: () => true });
  const handel = require('../server/kern/markt/handel')(ctx);
  const geopend = handel.reageer(ad.id, KOPER, 'Is deze fiets nog beschikbaar?');
  assert.equal(geopend.ok, true);
  assert.equal(geopend.chat.berichten[0].tekst, 'Is deze fiets nog beschikbaar?');
  assert.equal(handel.chatOpen(geopend.chat.id, { soort: 'lid', id: 'vreemde' }).status, 403);
  const voorstel = handel.dealVoorstel(geopend.chat.id, VERKOPER, 120);
  assert.equal(voorstel.ok, true);
  assert.equal(voorstel.chat.deal.bedrag, 120);
  assert.equal(handel.postvak(KOPER).length, 1);
  assert.equal(Object.hasOwn(ctx, 'chatPub'), false, 'deelmodules schrijven geen functies terug in de context');
});

/* ---- 29 december 2026: de prijs, de dubbele verkoop en de bevestiging ---- */
function wereld2() {
  const data = {};
  const rail = { stand: 'open' };
  const betaal = {
    maakBetaling: async (o) => ({ id: 'p-' + o.referentie, status: rail.stand, aanbieder: 'simulatie', bedrag: o.bedrag, valuta: 'eur' }),
    haalBetaling: async (a, id) => ({ id, status: rail.stand, aanbieder: 'simulatie' })
  };
  const betaalWaarheid = maakBetaalWaarheid({ d: () => data, save: () => {}, crypto, betaal });
  const ad = { id: 'ad1', titel: 'Fiets', prijs: 500, status: 'actief' };
  const markt = { chats: {} };
  const pk = (p) => (p && p.soort ? p.soort + '|' + p.id : '');
  const TWEEDE = { soort: 'lid', id: 'k2', naam: 'Tweede' };
  const cid = 'ad1:' + pk(KOPER), cid2 = 'ad1:' + pk(TWEEDE);
  for (const [c, k] of [[cid, KOPER], [cid2, TWEEDE]])
    markt.chats[c] = { adId: 'ad1', adTitel: 'Fiets', koper: k, verkoper: VERKOPER, berichten: [], at: 'x' };
  const d = maakDeal({ db: { data }, save: () => {}, crypto, schoon: (v) => String(v || ''), notify: () => {}, betaal, betaalWaarheid,
    haversine: () => 1, store: () => markt, kijk: () => markt, nu: () => new Date().toISOString(), pk, vind: (id) => (id === 'ad1' ? ad : null),
    chatId: (a, k) => a + ':' + k, sein: () => {}, SAMEN_VERS_MS: 60000 });
  const bevestig = async (r, centen) => { rail.stand = 'betaald';
    await betaalWaarheid.providerMelding({ eventId: 'e-' + r.betalingId, aanbieder: 'simulatie', providerId: 'p-' + r.betalingId,
      referentie: r.betalingId, status: 'betaald', bedrag: centen, valuta: 'eur' }); };
  return { d, cid, cid2, markt, ad, rail, TWEEDE, bevestig };
}

test('de koper kan de prijs niet vlak voor de overhandiging verlagen: de verkoper bevestigt het bedrag dat hij zag', () => {
  const w = wereld2();
  assert.equal(w.d.dealVoorstel(w.cid, VERKOPER, 500).ok, true);
  assert.equal(w.d.dealHier(w.cid, KOPER, 52, 4.9, 500).ok, true);
  // de koper zet de prijs op 1 euro, vlak voordat de verkoper op "Ik ben hier" tikt
  assert.equal(w.d.dealVoorstel(w.cid, KOPER, 1).ok, true);
  const v = w.d.dealHier(w.cid, VERKOPER, 52, 4.9, 500);
  // ZAKT OP: zonder de bedragvergelijking in dealHier komt hier een factuur van 1 euro
  assert.equal(v.status, 409);
  assert.equal(v.prijs, 1, 'de verkoper hoort wat de prijs nu is');
  assert.equal(w.markt.chats[w.cid].deal.samen, false);
  assert.equal(w.markt.chats[w.cid].deal.factuur, null, 'er is geen factuur van 1 euro');
  // zonder bedrag in het verzoek is er ook geen akkoord
  assert.equal(w.d.dealHier(w.cid, VERKOPER, 52, 4.9).status, 409);
  // pas als beiden hetzelfde bedrag bevestigen, komt de factuur
  w.d.dealVoorstel(w.cid, VERKOPER, 500);
  w.d.dealHier(w.cid, VERKOPER, 52, 4.9, 500);
  const k = w.d.dealHier(w.cid, KOPER, 52, 4.9, 500);
  assert.equal(k.samen, true);
  assert.equal(w.markt.chats[w.cid].deal.factuur.bedrag, 500);
});

async function totSamen(w, cid, koper) {
  w.d.dealVoorstel(cid, VERKOPER, 500);
  w.d.dealHier(cid, VERKOPER, 52, 4.9, 500);
  assert.equal(w.d.dealHier(cid, koper, 52, 4.9, 500).samen, true);
}

test('een advertentie wordt een keer verkocht: een tweede koper kan niet ook betalen', async () => {
  const w = wereld2();
  await totSamen(w, w.cid, KOPER); await totSamen(w, w.cid2, w.TWEEDE);
  const een = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  assert.equal(een.status, 402, 'de eerste betaling loopt');
  const twee = await w.d.dealBetaal(w.cid2, w.TWEEDE, 'apple-pay');
  // ZAKT OP: zonder het betaalslot start hier een tweede betaling voor hetzelfde stuk
  assert.equal(twee.status, 409);
  assert.match(twee.error, /rekent dit op dit moment af/);
  await w.bevestig(een, 50000);
  assert.equal(w.markt.chats[w.cid].deal.betaald, true);
  const laat = await w.d.dealBetaal(w.cid2, w.TWEEDE, 'apple-pay');
  assert.equal(laat.status, 409);
  assert.match(laat.error, /al aan iemand anders verkocht/);
  assert.equal(w.markt.chats[w.cid2].deal.betaald, false);
});

test('een geweigerde betaling geeft het stuk meteen weer vrij voor de volgende koper', async () => {
  const w = wereld2(); w.rail.stand = 'geweigerd';
  await totSamen(w, w.cid, KOPER); await totSamen(w, w.cid2, w.TWEEDE);
  assert.equal((await w.d.dealBetaal(w.cid, KOPER, 'apple-pay')).status, 402);
  w.rail.stand = 'open';
  const twee = await w.d.dealBetaal(w.cid2, w.TWEEDE, 'apple-pay');
  assert.equal(twee.status, 402, 'de tweede koper mag nu wel beginnen');
  assert.match(twee.error, /wacht op bevestiging/);
});

test('terwijl een betaling loopt, staat het bedrag vast', async () => {
  const w = wereld2();
  await totSamen(w, w.cid, KOPER);
  await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  // ZAKT OP: zonder de grendel in dealVoorstel wordt de deal hier vervangen
  assert.equal(w.d.dealVoorstel(w.cid, KOPER, 1).status, 409);
  assert.equal(w.markt.chats[w.cid].deal.bedrag, 500);
});

test('een bevestiging die niet bij de deal past, zet hem niet op betaald', async () => {
  const w = wereld2();
  await totSamen(w, w.cid, KOPER);
  const r = await w.d.dealBetaal(w.cid, KOPER, 'apple-pay');
  // de deal wordt buiten de grendel om vervangen (een oude stand, een herstel): het bedrag klopt niet meer
  w.markt.chats[w.cid].deal.bedrag = 900;
  await w.bevestig(r, 50000);
  // ZAKT OP: zonder pastBij() staat een deal van 900 euro op betaald na 500 euro
  assert.equal(w.markt.chats[w.cid].deal.betaald, false);
  assert.notEqual(w.ad.status, 'verkocht');
  assert.match(w.markt.chats[w.cid].deal.geschil.reden, /bedrag/);
});
