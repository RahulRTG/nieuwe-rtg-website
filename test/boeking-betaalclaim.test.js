/* BEWIJS: echte Vakwerk-, lidbetaal-, punten- en annuleereigenaars; expliciete
   RAM-collectiepoort en Pay-double. Bewijst domeinvolgorde en herstelbinding,
   geen HTTP, providerfinaliteit, fysieke opslag of multiworker-isolatie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vast = require('./lib/vaste-poort');
const kopie = x => structuredClone(x);
const grendel = () => { let open; return { wacht: new Promise(r => { open = r; }), open: () => open() }; };
function fixture() {
  const datum = new Date(Date.now() + 100 * 864e5).toISOString().slice(0, 10);
  const zaak = { code: 'CLAIM', name: 'Claimzaak', type: 'wellness', settings: { ordersOpen: true },
    services: [{ id: 'uur', name: 'Behandeling', price: 20, duurMin: 60 }],
    vakUren: { dagen: Array(7).fill(true), van: '09:00', tot: '11:00', capaciteit: 1 } };
  const sessie = { key: 'lid:A', tier: 'rtg' };
  const boek = (ref, key = sessie.key, status = 'wacht-op-betaling', tijd = '09:00') => ({
    ref, customerKey: key, customerTier: 'rtg', customerCodename: key === sessie.key ? 'ALFA' : 'BETA',
    supplierCode: zaak.code, supplierName: zaak.name, service: { ...zaak.services[0] }, price: 20,
    wanneer: datum + ' ' + tijd, status, paid: false, betaalMoment: 'vooraf', at: new Date().toISOString() });
  const db = { data: { suppliers: [zaak], boekingen: [boek('A'), boek('B', 'lid:B')],
    vakRitmes: [], vakOffertes: [], punten: {}, payIdem: {}, payIdemAfdruk: {} } };
  let geldig = true, voorPoort = null, betalen = null, retour = null, payAantal = 0, retourAantal = 0, tegoed = 0, inCollectie = false;
  const effecten = [];
  function bewerkCollectie(typen, werk, opties) {
    assert.equal(opties.duurzaam, true);
    const doe = () => {
      const w = Object.fromEntries(Object.keys(typen).map(k => [k, kopie(db.data[k] ?? (typen[k].endsWith('lijst') ? [] : typen[k] === 'teller' ? 0 : {}))]));
      vast.bevries(typen, w);
      const bestaat = Object.fromEntries(Object.keys(typen).map(k => [k, Object.hasOwn(db.data, k)]));
      assert.equal(inCollectie, false, 'geen geneste collectietransactie');
      let r; inCollectie = true;
      try { r = werk(w, { bestaat }); } finally { inCollectie = false; }
      assert.equal(typeof r?.then, 'undefined', 'geen async werk binnen collectiecallback');
      if (!r.error) Object.assign(db.data, vast.los(typen, w));
      return r;
    };
    return voorPoort ? voorPoort().then(doe) : doe();
  }
  const findSupplier = code => db.data.suppliers.find(s => s.code === code);
  const tel = naam => () => effecten.push(naam);
  const vak = require('../server/kern/vakwerk').maakVakwerk({ db, save: tel('save'), crypto, bewerkCollectie, findSupplier,
    boekingenVanZaak: code => db.data.boekingen.filter(b => b.supplierCode === code), ordersVanZaak: () => [],
    notify: tel('lid'), notifySupplier: tel('zaak'), sseToCustomer: tel('lid-sync'), sseToSupplier: tel('zaak-sync') }).vakwerk;
  const pay = require('../server/kern/pay/zaakbetaling')({ schoon: x => x, d: () => db.data });
  pay.betaalZaak = async (a, o) => {
    payAantal++;
    if (betalen) { const r = await betalen(a); if (r) return r; }
    const r = { ok: true, betaaldCenten: a.centen, bijgelegdCenten: a.bijlageCenten, afhandeling: o.afhandeling, zaakRef: a.ref };
    const sleutel = 'zaakbetaling:' + a.codenaam + ':' + a.idem;
    db.data.payIdem[sleutel] = r;
    db.data.payIdemAfdruk[sleutel] = ['zaakbetaling', a.codenaam, a.supplierCode, a.centen, a.bijlageCenten].join('|');
    return r;
  };
  // De geïntegreerde Pay-eigenaar leest het bewijs; alleen de geldstap is een double.
  assert.equal(typeof pay.ontvangstTerugZaak, 'function');
  pay.terugZaak = async a => {
    retourAantal++;
    const r = retour ? await retour(a) : { ok: true, terugCenten: a.centen + a.bijlageCenten };
    if (r.ok) {
      const terugBinding = { lid: a.codenaam, zaak: a.supplierCode, centen: a.centen,
        bijlageCenten: a.bijlageCenten, ref: a.ref ?? null };
      const sleutel = 'zaakterug:' + a.codenaam + ':' + a.idem;
      db.data.payIdem[sleutel] = { ...r, terugBinding };
      db.data.payIdemAfdruk[sleutel] = 'zaakterug|' + JSON.stringify(terugBinding);
    }
    return r;
  };
  const ctx = { db, bewerkCollectie, save: tel('save'), pay, vakwerk: vak, findSupplier,
    liveCodename: s => s.key === sessie.key ? 'ALFA' : 'BETA',
    pasTegoedToe: () => tegoed, herstelTegoed() {},
    boekingMetRef: ref => db.data.boekingen.find(b => b.ref === ref),
    factuurVoorLid: tel('factuur'), openLijnVoor: tel('contact'), notifySupplier: tel('melding'),
    sseToSupplier: tel('zaak-sync'), sseToOffice: tel('office-sync') };
  // De echte factuureigenaar op dezelfde RAM-poort; alleen de geldstap is een double.
  const facturatie = require('../server/kern/facturatie').maakFacturatie({ db, save: tel('save'), crypto, findSupplier, bewerkCollectie });
  ctx.crypto = crypto;
  ctx.boekingFactuur = require('../server/kern/lidacties/factuur').maakBoekingFactuur(facturatie, ctx);
  const maakBetaler = () => require('../server/kern/lidacties/boekingen')({ ...ctx }).betaalBoekingVoor;
  const betaal = maakBetaler();
  const opties = { actueel: () => geldig };
  const annuleer = require('../server/kern/ervaring/leden/boeking-annuleren')({
    vakwerkVan: () => vak, payVan: () => pay, nu: () => new Date().toISOString(),
    notifySupplier: tel('annulering'), sseToSupplier: tel('zaak-sync'), sseToOffice: tel('office-sync'), meldWachtlijst() {} });
  return { db, vak, sessie, datum, boek, effecten, pay, opties,
    betaal: (ref = 'A', s = sessie) => betaal(s, { ref }, opties),
    andereBetaler: (ref = 'A') => maakBetaler()(sessie, { ref }, opties),
    annuleer: (ref = 'A') => annuleer(sessie, ref, opties),
    get payAantal() { return payAantal; }, get retourAantal() { return retourAantal; }, get inCollectie() { return inCollectie; }, set geldig(x) { geldig = x; },
    set tegoed(x) { tegoed = x; }, set voorPoort(x) { voorPoort = x; }, set betalen(x) { betalen = x; }, set retour(x) { retour = x; } };
}

test('Agenda: actuele bevoegdheid wordt na wachten op de claimpoort opnieuw beoordeeld', async () => {
  const f = fixture(), g = grendel(), binnen = grendel(), voor = kopie(f.db.data);
  f.voorPoort = () => { binnen.open(); return g.wacht; };
  const betaling = f.betaal(); await binnen.wacht; f.geldig = false; g.open();
  assert.equal((await betaling).status, 403);
  assert.deepEqual(f.db.data, voor); assert.equal(f.payAantal, 0); assert.deepEqual(f.effecten, []);
});

test('Agenda: claim vóór Pay blokkeert concurrente activatie, ritme, offerte en bronwijziging', async () => {
  const f = fixture(), g = grendel(), binnen = grendel();
  f.betalen = () => { binnen.open(); return g.wacht; };
  const betaling = f.betaal(); await binnen.wacht;
  const claim = kopie(f.db.data.boekingen[0].betaalClaim);
  assert.equal(claim.fase, 'betaling'); assert.equal(claim.idem, 'boeking:A'); assert.ok(claim.poging);
  assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['10:00']);
  assert.equal((await f.betaal('B', { key: 'lid:B', tier: 'rtg' })).status, 409);
  assert.equal((await f.andereBetaler()).status, 503);
  assert.equal(f.payAantal, 1, 'een eigen pending retry start geen tweede Pay-opdracht');
  assert.equal((await f.vak.boekingVraag(f.boek('C', 'lid:C', 'aangevraagd'),
    { date: f.datum, time: '09:00' }, f.opties)).status, 409);
  assert.equal((await f.vak.ritmeStart({ key: 'lid:C', tier: 'rtg', codename: 'GAMMA' },
    { supplierCode: 'CLAIM', serviceId: 'uur', intervalWeken: 1, tijd: '09:00', start: f.datum }, f.opties)).status, 409);
  assert.deepEqual(f.db.data.vakRitmes, []);
  f.db.data.vakOffertes.push({ id: 'O', supplierCode: 'CLAIM', customerKey: 'lid:C', customerTier: 'rtg',
    customerCodename: 'GAMMA', status: 'aangeboden', prijs: 20, omschrijving: 'Vrije offerte', wens: f.datum + ' 09:00' });
  const offerte = kopie(f.db.data.vakOffertes);
  assert.equal((await f.vak.offerteAkkoord('lid:C', { id: 'O' }, f.opties)).status, 409);
  assert.deepEqual(f.db.data.vakOffertes, offerte);
  assert.equal((await f.vak.urenZet('CLAIM', { capaciteit: 2 }, f.opties)).status, 409);
  assert.equal((await f.vak.dienstZet('CLAIM', { action: 'remove', id: 'uur' }, f.opties)).status, 409);
  assert.equal((await f.vak.boekingStatus('CLAIM', 'A', 'geweigerd', f.opties)).status, 409);
  assert.equal((await f.annuleer()).status, 409);
  assert.deepEqual(f.db.data.boekingen[0].betaalClaim, claim);
  g.open(); assert.equal((await betaling).ok, true);
  assert.equal(f.db.data.boekingen[0].betaalClaim.fase, 'betaald');
  assert.equal(f.db.data.punten['lid:A'].saldo, 2);
  const na = kopie(f.db.data), effecten = [...f.effecten];
  // Nog eens betalen geeft dezelfde ontvangst en factuur terug en verandert niets.
  const nogEens = await f.betaal();
  assert.equal(nogEens.ok, true); assert.equal(nogEens.herhaald, true); assert.equal(f.db.data.facturen.length, 1);
  assert.deepEqual(f.db.data, na); assert.deepEqual(f.effecten, effecten); assert.equal(f.payAantal, 1);
});

test('Agenda: ritmetick plant geen tweede afspraak over een open betaalclaim', async () => {
  const f = fixture(), g = grendel(), binnen = grendel();
  f.db.data.vakRitmes.push({ id: 'R', supplierCode: 'CLAIM', supplierName: 'Claimzaak', serviceId: 'uur',
    customerKey: 'lid:C', customerTier: 'rtg', customerCodename: 'GAMMA', dienstNaam: 'Behandeling',
    actief: true, intervalWeken: 1, start: f.datum, tijd: '09:00' });
  f.betalen = () => { binnen.open(); return g.wacht; };
  const betaling = f.betaal(); await binnen.wacht;
  const voor = kopie(f.db.data.vakRitmes);
  assert.equal(await f.vak.ritmeTick('CLAIM', f.opties), 0);
  assert.deepEqual(f.db.data.vakRitmes, voor); assert.equal(f.db.data.boekingen.length, 2);
  g.open(); await betaling;
});

for (const gedrag of ['onbekend', 'te-groot']) test('Agenda: betaaluitkomst ' + gedrag + ' heeft een expliciete vrijgavegrens', async () => {
  const f = fixture(), voor = kopie(f.db.data.boekingen);
  f.betalen = () => { if (gedrag === 'onbekend') throw new Error('proef: verbinding verloren');
    return { status: 400, code: 'boeking-te-groot', error: 'Te groot voor Pay.' }; };
  const r = await f.betaal();
  assert.equal(r.status, gedrag === 'onbekend' ? 503 : 400);
  if (gedrag === 'onbekend') {
    assert.equal(f.db.data.boekingen[0].betaalClaim.fase, 'betaling');
    assert.equal((await f.andereBetaler()).status, 503); assert.equal(f.payAantal, 1);
  } else assert.deepEqual(f.db.data.boekingen, voor);
  assert.equal(f.db.data.boekingen[0].paid, false); assert.deepEqual(f.effecten, []);
});

test('Agenda: intrekking tijdens Pay bewaart ontvangst en claim voor eigen geautoriseerd herstel', async () => {
  const f = fixture(), g = grendel(), binnen = grendel();
  f.betalen = () => { binnen.open(); return g.wacht; };
  const p = f.betaal(); await binnen.wacht; f.geldig = false; g.open();
  assert.equal((await p).status, 403); assert.equal(f.db.data.boekingen[0].paid, false);
  assert.ok(f.db.data.payIdem['zaakbetaling:ALFA:boeking:A']);
  assert.equal(f.db.data.boekingen[0].betaalClaim.fase, 'betaling');
  assert.deepEqual(f.effecten, []);
  f.db.data.boekingen[0].at = new Date(Date.now() - 90 * 60000).toISOString();
  f.geldig = true;
  assert.equal((await f.andereBetaler()).ok, true); assert.equal(f.payAantal, 1);
  assert.equal(f.db.data.boekingen[0].paid, true); assert.equal(f.db.data.punten['lid:A'].saldo, 2);
  assert.equal(f.db.data.facturen.length, 1, 'precies een factuur na herstel');
});

test('Agenda: gewijzigde bron na Pay geeft geen hybride boeking of vrijgave', async () => {
  const f = fixture(), g = grendel(), binnen = grendel();
  f.betalen = () => { binnen.open(); return g.wacht; };
  const p = f.betaal(); await binnen.wacht;
  f.db.data.boekingen[0].wanneer = f.datum + ' 10:00';
  assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['10:00'], 'de claim houdt haar oorspronkelijke uur');
  g.open(); assert.equal((await p).status, 409);
  assert.equal(f.db.data.boekingen[0].paid, false); assert.equal(f.db.data.boekingen[0].betaalClaim.fase, 'betaling');
  assert.equal((await f.andereBetaler()).status, 409); assert.equal(f.payAantal, 1);
  assert.deepEqual(f.effecten, []);
});

for (const gedrag of ['ontbreekt', 'gedeeltelijk', 'worp', 'intrekking', 'volledig'])
  test('Agenda: annulering ' + gedrag + ' geeft capaciteit uitsluitend na volledige terugbetaling vrij', async () => {
    const f = fixture(); if (gedrag === 'gedeeltelijk') f.tegoed = 10;
    assert.equal((await f.betaal()).ok, true);
    const betaalstand = kopie(f.db.data.boekingen[0]);
    if (gedrag === 'ontbreekt') delete f.pay.terugZaak;
    if (gedrag === 'gedeeltelijk') f.retour = () => ({ ok: true, terugCenten: 1000, bijlageOpen: 1000, waarschuwing: 'De RTG-bijlage kon niet worden terugbetaald.' });
    if (gedrag === 'worp') f.retour = () => { throw new Error('onzekere refund'); };
    if (gedrag === 'intrekking') f.retour = a => { f.geldig = false; return { ok: true, terugCenten: a.centen + a.bijlageCenten }; };
    const r = await f.annuleer(), b = f.db.data.boekingen[0];
    if (gedrag === 'volledig') {
      assert.equal(r.ok, true); assert.equal(b.status, 'geweigerd'); assert.equal(b.refunded, true); assert.equal(b.paid, true);
      const weer = await f.betaal(); assert.equal(weer.status, 409); assert.match(weer.error, /geannuleerd/, 'terug is geen open betaling en ook geen "Al betaald."');
      assert.equal(b.payTerugCenten, 2000); assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['09:00', '10:00']);
    } else {
      assert.equal(r.status, gedrag === 'intrekking' ? 403 : 503);
      assert.equal(b.paid, true); assert.equal(b.status, betaalstand.status); assert.equal(b.refunded, undefined);
      assert.equal(b.betaalClaim.fase, 'terugbetaling'); assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['10:00']);
      const voorHerhaling = kopie(f.db.data), aantal = f.retourAantal; f.geldig = true;
      const herhaald = await f.annuleer();
      assert.equal(f.retourAantal, aantal, 'een open refund begint geen tweede geldstap');
      if (gedrag === 'intrekking') {
        assert.equal(herhaald.ok, true, 'de bestaande complete ontvangst rondt lokaal af na nieuw gezag');
        assert.equal(f.db.data.boekingen[0].refunded, true);
        assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['09:00', '10:00']);
      } else {
        assert.equal(herhaald.status, 503);
        if (gedrag !== 'gedeeltelijk') assert.equal(herhaald.code, 'BOEKING_TERUGBETALING_OPEN');
        assert.deepEqual(f.db.data, voorHerhaling);
      }
    }
  });

test('Agenda: een volledig refundantwoord zonder bewaarde ontvangst geeft geen lokale vrijgave', async () => {
  const f = fixture(); assert.equal((await f.betaal()).ok, true); let geldstappen = 0;
  f.pay.terugZaak = async a => { geldstappen++; return { ok: true, terugCenten: a.centen + a.bijlageCenten }; };
  const r = await f.annuleer();
  assert.equal(r.status, 503); assert.equal(f.db.data.boekingen[0].paid, true);
  assert.equal(f.db.data.boekingen[0].betaalClaim.fase, 'terugbetaling');
  assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['10:00']);
  assert.equal((await f.annuleer()).status, 503); assert.equal(geldstappen, 1);
});

test('Agenda: refundbewijs van een andere bron rondt een bestaande claim niet af', async () => {
  const f = fixture(); assert.equal((await f.betaal()).ok, true);
  f.retour = a => { f.geldig = false; return { ok: true, terugCenten: a.centen + a.bijlageCenten }; };
  assert.equal((await f.annuleer()).status, 403);
  const sleutel = 'zaakterug:ALFA:terug:A', bewijs = f.db.data.payIdem[sleutel];
  bewijs.terugBinding.ref = 'ANDERE-BOEKING';
  f.db.data.payIdemAfdruk[sleutel] = 'zaakterug|' + JSON.stringify(bewijs.terugBinding);
  const voor = kopie(f.db.data), aantal = f.retourAantal; f.geldig = true;
  assert.equal((await f.annuleer()).status, 409);
  assert.equal(f.retourAantal, aantal); assert.deepEqual(f.db.data, voor);
  assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['10:00']);
});

test('Agenda: geweigerde capaciteit raakt de zorg-eigenaar niet', async () => {
  const f = fixture(); f.db.data.boekingen[0].status = 'aangevraagd';
  const voor = kopie(f.db.data); let zorgLezingen = 0;
  const r = await f.vak.boekingVraag(f.boek('Z', 'lid:Z', 'aangevraagd'),
    { date: f.datum, time: '09:00' }, f.opties, () => { zorgLezingen++; return { medisch: 'PRIVÉ-PROEF' }; });
  assert.equal(r.status, 409); assert.equal(zorgLezingen, 0); assert.deepEqual(f.db.data, voor);
});

test('Agenda: zorglezing gebeurt buiten de transactie en hechten bewaart een inmiddels bevestigde status', async () => {
  const f = fixture(), zorg = { medisch: 'PRIVE-PROEF', bron: 'zorgprofiel' };
  const r = await f.vak.boekingVraag(f.boek('Z', 'lid:Z', 'aangevraagd'),
    { date: f.datum, time: '09:00' }, f.opties, () => {
      assert.equal(f.inCollectie, false, 'de schrijvende zorg-eigenaar zit buiten de boekingstransactie');
      assert.ok(f.db.data.boekingen.some(b => b.ref === 'Z'), 'de aanvraag bestaat al');
      assert.equal(f.vak.boekingStatus('CLAIM', 'Z', 'bevestigd', f.opties).ok, true);
      f.effecten.push('zorginzage'); return zorg;
    });
  assert.equal(r.ok, true); assert.equal(r.boeking.status, 'bevestigd'); assert.deepEqual(r.boeking.zorg, zorg);
  assert.deepEqual(f.db.data.boekingen.find(b => b.ref === 'Z').zorg, zorg);
  assert.deepEqual(f.effecten, ['zorginzage']);
});

test('Agenda: mislukte zorghechting meldt de reeds vastgelegde aanvraag zonder zorginhoud in de fout', async () => {
  const f = fixture();
  const r = await f.vak.boekingVraag(f.boek('Z', 'lid:Z', 'aangevraagd'),
    { date: f.datum, time: '09:00' }, f.opties, () => {
      assert.equal(f.inCollectie, false);
      f.voorPoort = () => Promise.reject(Error('proef: tweede commit mislukt'));
      return { medisch: 'PRIVE-PROEF' };
    });
  assert.equal(r.status, 503); assert.equal(r.code, 'BOEKING_ZORG_OPEN'); assert.equal(r.ref, 'Z');
  assert.equal(r.boekingAangevraagd, true); assert.equal(r.zorgKoppeling, 'open');
  assert.equal(JSON.stringify(r).includes('PRIVE-PROEF'), false);
  const b = f.db.data.boekingen.find(x => x.ref === 'Z');
  assert.equal(b.status, 'aangevraagd'); assert.equal(b.zorg, undefined);
  assert.deepEqual(f.vak.slots('CLAIM', 'uur', f.datum).tijden, ['10:00']);
});
