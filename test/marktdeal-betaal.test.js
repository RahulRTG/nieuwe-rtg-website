/* Tweedehands: koper en verkoper rekenen ONDERLING af (besluit eigenaar, 29 december
   2026; server/kern/markt/handel/dealbetaal.js).

   Twee dingen. De verkoper bevestigt dat hij het geld heeft, en alleen dan is de deal
   betaald en de advertentie verkocht; er start nooit een betaling via RTG. En een
   betaling die VOOR het besluit al liep, loopt goed af: pas betaald als hij definitief
   is, precies een keer, en nooit stil weg als hij niet meer bij de deal past. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const maakDeal = require('../server/kern/markt/handel/deal');
const maakBetaalWaarheid = require('../server/kern/betaalwaarheid');
const oudeBetaling = require('./lib/marktoudebetaling');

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

for (const stand of ['geweigerd', 'teruggeboekt', 'open']) {
  test('een lopende oude betaling die ' + stand + ' is, zet de deal niet op betaald', async () => {
    const w = wereld(stand);
    await oudeBetaling(w).catch(() => {});
    assert.equal(w.chat.deal.betaald, false);
    assert.notEqual(w.ad.status, 'verkocht');
    assert.equal(naarVerkoper(w).length, 0);
  });
}

test('een oude betaling die alsnog bevestigd wordt, telt precies een keer', async () => {
  const w = wereld('open');
  const r = await oudeBetaling(w);
  // zolang hij loopt kan de verkoper niet ook "contant ontvangen" melden
  assert.equal(w.d.dealBetaal(w.cid, VERKOPER).status, 409);
  w.rail.stand = 'betaald';
  const melding = { eventId: 'e1', aanbieder: 'simulatie', providerId: 'p-' + r.betalingId, referentie: r.betalingId, status: 'betaald', bedrag: 12000, valuta: 'eur' };
  await w.betaalWaarheid.providerMelding(melding);
  await w.betaalWaarheid.providerMelding(Object.assign({}, melding, { eventId: 'e2' }));
  assert.equal(w.chat.deal.betaald, true);
  assert.equal(w.ad.status, 'verkocht');
  assert.equal(naarVerkoper(w).length, 1, 'de verkoper hoort het een keer');
  assert.equal(w.chat.berichten.filter((b) => /Betaald via/.test(b.tekst)).length, 1);
});

test('de verkoper bevestigt de ontvangst; RTG start geen betaling', () => {
  const w = wereld('betaald');
  // ZAKT OP: zonder de rolcontrole stempelt de koper zijn eigen betaling af
  const koper = w.d.dealBetaal(w.cid, KOPER);
  assert.equal(koper.status, 403); assert.match(koper.error, /verkoper zelf/);
  assert.equal(w.d.dealBetaal(w.cid, { soort: 'lid', id: 'x' }).status, 403);
  assert.equal(w.chat.deal.betaald, false);
  const r = w.d.dealBetaal(w.cid, VERKOPER);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.chat.deal.methode, 'onderling'); assert.equal(r.chat.deal.magBevestigen, false);
  assert.equal(w.ad.status, 'verkocht');
  assert.equal(w.rail.gemaakt, 0, 'er is geen betaling via RTG gestart');
  assert.deepEqual(w.seinen.map(s => [s.wie, s.m.title]), [['lid|k1', 'Ontvangst bevestigd']]);
  assert.equal(w.d.dealBetaal(w.cid, VERKOPER).status, 409);
  assert.equal(w.chat.berichten.length, 1);
});

test('bevestigen kan pas als ze samen zijn', () => {
  const w = wereld('open'); w.chat.deal.samen = false;
  assert.equal(w.d.dealBetaal(w.cid, VERKOPER).status, 409);
  assert.equal(w.chat.deal.betaald, false);
});

test('komt een oude betaling binnen nadat er onderling is afgerekend, dan wordt dat een geschil en verdwijnt het niet stil', async () => {
  const w = wereld('open');
  const r = await oudeBetaling(w); w.ad.betaalSlot.at = 0; // het slot is verlopen
  assert.equal(w.d.dealBetaal(w.cid, VERKOPER).ok, true);
  w.rail.stand = 'betaald';
  await w.betaalWaarheid.providerMelding({ eventId: 'e1', aanbieder: 'simulatie', providerId: 'p-' + r.betalingId, referentie: r.betalingId, status: 'betaald', bedrag: 12000, valuta: 'eur' });
  // ZAKT OP: zonder de regel over 'onderling' in pastBij() is er dubbel betaald zonder spoor
  assert.match(w.chat.deal.geschil.reden, /onderling/);
  assert.equal(w.chat.deal.methode, 'onderling');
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
  return { d, cid, cid2, markt, ad, rail, TWEEDE, bevestig, betaalWaarheid };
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

test('een advertentie wordt een keer verkocht: een tweede koper krijgt hem niet ook', async () => {
  const w = wereld2();
  await totSamen(w, w.cid, KOPER); await totSamen(w, w.cid2, w.TWEEDE);
  assert.equal(w.d.dealBetaal(w.cid, VERKOPER).ok, true);
  // ZAKT OP: zonder elders() is dezelfde fiets twee keer verkocht
  const laat = w.d.dealBetaal(w.cid2, VERKOPER);
  assert.equal(laat.status, 409);
  assert.match(laat.error, /al aan iemand anders verkocht/);
  assert.equal(w.markt.chats[w.cid2].deal.betaald, false);
});

test('terwijl een oude betaling loopt, staan het bedrag en het stuk vast', async () => {
  const w = wereld2();
  await totSamen(w, w.cid, KOPER); await totSamen(w, w.cid2, w.TWEEDE);
  await oudeBetaling({ ...w, chat: w.markt.chats[w.cid] });
  // ZAKT OP: zonder de grendel in dealVoorstel wordt de deal hier vervangen
  assert.equal(w.d.dealVoorstel(w.cid, KOPER, 1).status, 409);
  assert.equal(w.markt.chats[w.cid].deal.bedrag, 500);
  assert.match(w.d.dealBetaal(w.cid2, VERKOPER).error, /rekent dit op dit moment af/);
});

test('een bevestiging die niet bij de deal past, zet hem niet op betaald', async () => {
  const w = wereld2();
  await totSamen(w, w.cid, KOPER);
  const r = await oudeBetaling({ ...w, chat: w.markt.chats[w.cid] });
  // de deal wordt buiten de grendel om vervangen (een oude stand, een herstel): het bedrag klopt niet meer
  w.markt.chats[w.cid].deal.bedrag = 900;
  await w.bevestig(r, 50000);
  // ZAKT OP: zonder pastBij() staat een deal van 900 euro op betaald na 500 euro
  assert.equal(w.markt.chats[w.cid].deal.betaald, false);
  assert.notEqual(w.ad.status, 'verkocht');
  assert.match(w.markt.chats[w.cid].deal.geschil.reden, /bedrag/);
});
