/* BEWIJS: echte Pay-grootboekbetaling uit gecontroleerd beginsaldo, SQLite,
   verse processen en SIGKILL rond de factuurcommit. Geen HTTP/provider- of
   stroomuitvalbewijs. Berichten zijn tellende doubles; hun afwezigheid bij
   herstel wordt afzonderlijk getoetst. Geen oude paid-facturen reconstrueren. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { start, draai, REF, KLANT, ZAAK, ONTVANGST } = require('./lib/factuur-herstelkind');
function plek(t) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-factuurherstel-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }
function betaald(s) {
  assert.equal(s.boekingen[0].paid, true);
  assert.equal(s.boekingen[0].betaalClaim.fase, 'betaald');
  assert.equal(s.geld.filter(r => r.ref === REF && r.van === 'lid:ALFA').length, 1);
  assert.equal(s.saldi['lid:ALFA'], 7580);
  assert.equal(s.saldi['partner:FACTUUR-ZAAK'], 2420);
  assert.equal(Object.values(s.saldi).reduce((a, b) => a + b, 0), 0);
  assert.equal(s.receipt.lidBevestigd, true);
}
function zelfdeGeld(a, b) {
  for (const k of ['saldi', 'geld', 'punten', 'boekingen']) assert.deepEqual(b[k], a[k], k + ' blijft bij herstel gelijk');
}
function factuur(s) {
  assert.equal(s.facturen.length, 1); assert.equal(s.teller, 1);
  assert.equal(s.receipt.factuur.id, s.facturen[0].id);
  assert.equal(s.receipt.factuur.nummer, s.facturen[0].nummer);
  assert.equal(s.receipt.factuur.opdracht, s.facturen[0].ontvangstBinding.opdracht);
  const opdracht = JSON.parse(s.receipt.afhandeling).factuurOpdracht;
  assert.equal(opdracht.ref, REF); assert.equal(opdracht.factuur.totaal, 24.20);
  assert.equal(s.facturen[0].totaal, 24.20);
}
async function crash(d, grens) {
  const r = await start(d, 'pay', { grens }).klaar;
  assert.equal(r.signal, 'SIGKILL', r.fouten + r.uitvoer);
  const bewijs = JSON.parse(r.uitvoer.trim().split('\n').at(-1));
  assert.equal(bewijs.grens, grens); betaald(bewijs.stand); return bewijs.stand;
}
test('Boekingsfactuur: gewone betaling en eigen retry houden exact een factuur, nummer en debit', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed');
  const a = await draai(d, 'pay'); assert.equal(a.antwoord.ok, true); assert.equal(a.antwoord.factuurOpen, undefined);
  betaald(a.na); factuur(a.na); assert.equal(a.payAanroepen, 1);
  const b = await draai(d, 'herstel'); assert.equal(b.antwoord.herhaald, true);
  assert.equal(b.payAanroepen, 0); assert.equal(b.meldingen, 0);
  assert.deepEqual(b.na, a.na); factuur(b.na);
});
for (const grens of ['voor-factuurcommit', 'na-factuurcommit'])
  test('Boekingsfactuur: verse worker herstelt SIGKILL ' + grens, { timeout: 30000 }, async t => {
    const d = plek(t); await draai(d, 'seed'); const vast = await crash(d, grens);
    assert.equal(vast.facturen.length, grens === 'voor-factuurcommit' ? 0 : 1);
    if (grens === 'voor-factuurcommit') {
      assert.equal(vast.receipt.factuur, undefined);
      assert.equal(JSON.parse(vast.receipt.afhandeling).factuurOpdracht.factuur.regels[0].btw, 21);
    } else factuur(vast);
    const terug = await draai(d, 'herstel'); assert.equal(terug.antwoord.ok, true);
    betaald(terug.na); factuur(terug.na); zelfdeGeld(vast, terug.na);
    assert.equal(terug.payAanroepen, 0); assert.equal(terug.meldingen, 0);
    const nogmaals = await draai(d, 'herstel'); assert.deepEqual(nogmaals.na, terug.na);
  });
for (const grens of ['rollback', 'onzeker'])
  test('Boekingsfactuur: ' + grens + ' geeft betaald met factuur-open en behoudt de claim', { timeout: 30000 }, async t => {
    const d = plek(t); await draai(d, 'seed');
    const a = await draai(d, 'pay', { grens });
    assert.equal(a.antwoord.ok, true); assert.equal(a.antwoord.factuurOpen, true); betaald(a.na);
    assert.equal(a.na.facturen.length, grens === 'rollback' ? 0 : 1);
    assert.equal(a.na.teller, grens === 'rollback' ? 0 : 1);
    const b = await draai(d, 'herstel'); factuur(b.na); zelfdeGeld(a.na, b.na);
    assert.equal(b.payAanroepen, 0); assert.equal(b.meldingen, 0);
  });
test('Boekingsfactuur: herstel gebruikt de bewaarde naam, regels en btw, geen gewijzigd huidig tarief', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed'); const vast = await crash(d, 'voor-factuurcommit');
  await draai(d, 'wijzig-tarief');
  const r = await draai(d, 'herstel'); factuur(r.na);
  const bron = JSON.parse(vast.receipt.afhandeling).factuurOpdracht.factuur;
  assert.deepEqual(r.na.facturen[0].regels, bron.regels);
  assert.deepEqual(r.na.facturen[0].verkoper, bron.verkoper);
  assert.equal(r.na.facturen[0].btwBedrag, bron.btwBedrag);
  assert.equal(r.payAanroepen, 0); assert.equal(r.meldingen, 0);
});
test('Boekingsfactuur: verdwenen factuur, ontbrekende opdracht en afwijkende binding vragen herstel zonder nieuw nummer', { timeout: 60000 }, async t => {
  for (const gebrek of ['factuur', 'opdracht', 'binding', 'bedrag']) {
    const d = plek(t); await draai(d, 'seed'); const a = await draai(d, 'pay');
    if (gebrek === 'factuur') await draai(d, 'corrupt', { key: 'facturen', waarde: [] });
    else if (gebrek === 'bedrag') { const f = a.na.facturen; f[0].totaal++; await draai(d, 'corrupt', { key: 'facturen', waarde: f }); }
    else {
      const r = a.na.receipt;
      if (gebrek === 'opdracht') { const p = JSON.parse(r.afhandeling); delete p.factuurOpdracht; r.afhandeling = JSON.stringify(p); }
      else r.factuur.opdracht = 'niet-dezelfde-opdracht';
      await draai(d, 'corrupt', { key: 'payIdem', waarde: { [ONTVANGST]: r } });
    }
    const b = await draai(d, 'herstel'); assert.equal(b.antwoord.factuurOpen, true, gebrek);
    assert.equal(b.na.teller, 1); zelfdeGeld(a.na, b.na);
    assert.equal(b.payAanroepen, 0); assert.equal(b.meldingen, 0);
  }
});
test('Boekingsfactuur: ingetrokken gezag krijgt geen herstelantwoord of mutatie', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed'); const vast = await crash(d, 'voor-factuurcommit');
  const r = await draai(d, 'herstel', { gezag: false }); assert.equal(r.antwoord.status, 403);
  assert.deepEqual(r.na, vast); assert.equal(r.payAanroepen, 0); assert.equal(r.meldingen, 0);
});
test('Boekingsfactuur: intrekking tijdens herhaald factuurherstel weigert het antwoord zonder neveneffect', async () => {
  // Echte betaalBoekingVoor; gecontroleerde claim en vertraagde factuurpoort.
  // Geen echte accountresolver, HTTP of fysieke opslag in deze gezagsproef.
  for (const uitkomst of [{ ok: true, factuur: { id: 'F', nummer: 'RTG-2026-000001' } }, { factuurOpen: true }]) {
    let actueel = true, begonnen, hervat;
    const gestart = new Promise(r => { begonnen = r; }), wacht = new Promise(r => { hervat = r; });
    const stand = { geld: ['eerste debit'], punten: ['eerste toekenning'], berichten: ['eerste melding'] };
    const voor = JSON.stringify(stand), effect = veld => () => stand[veld].push('opnieuw');
    const boeking = { ref: 'B', paid: true, betaalClaim: { codenaam: 'ALFA' } };
    const eigenaar = require('../server/kern/lidacties/boekingen')({
      liveCodename: () => 'ALFA',
      pay: { betaalZaak: effect('geld'), ontvangstZaak() {} },
      pasTegoedToe: effect('punten'), herstelTegoed: effect('punten'), verdienPunten: effect('punten'),
      notifySupplier: effect('berichten'), sseToSupplier: effect('berichten'), sseToOffice: effect('berichten'),
      openLijnVoor: effect('berichten'),
      vakwerk: { async betaalClaim() { return { reedsBetaald: true, boeking }; } },
      boekingFactuur: { async afronden() { begonnen(); await wacht; return uitkomst; } }
    });
    const pending = eigenaar.betaalBoekingVoor({ key: 'k:ALFA' }, { ref: 'B' }, { actueel: () => actueel });
    await gestart; actueel = false; hervat();
    assert.deepEqual(await pending, { status: 403, error: 'Uw bevoegdheid voor deze betaling is veranderd.' });
    assert.equal(JSON.stringify(stand), voor); assert.equal(boeking.paid, true);
  }
});
// Hieronder: echte helper/requestcontext met een expliciete factuurdouble.
// Dit bewijst ordering en terugmelding, geen HTTP- of fysieke PG-geldcommit.
test('Lidfactuur: de caller kan de poging afwachten en krijgt alleen de factuurverwijzing', async () => {
  let hervat, begonnen, klaar = false;
  const wacht = new Promise(r => { hervat = r; }), gestart = new Promise(r => { begonnen = r; });
  const helper = require('../server/kern/lidacties/factuur').maakFactuurVoorLid({
    async boekMetCodenaam(b) { begonnen(); await wacht; assert.equal(b.regels[0].stuk, 12);
      return { ok: true, factuur: { id: 'F', nummer: 'RTG-2026-000001', koper: 'niet projecteren' } }; }
  });
  const b = { supplierCode: 'Z', ref: 'R', regels: [{ stuk: 12 }] };
  const uit = helper(b).then(r => { klaar = true; return r; });
  await gestart; b.regels[0].stuk = 99; assert.equal(klaar, false); hervat();
  assert.deepEqual(await uit, { factuurOpen: false, factuur: { id: 'F', nummer: 'RTG-2026-000001' } });
});
test('Lidfactuur: fout en ontbrekende eigenaar maken de betaalde transactie niet ongedaan', async () => {
  const maak = require('../server/kern/lidacties/factuur').maakFactuurVoorLid;
  for (const eigenaar of [null, { async boekMetCodenaam() { throw Error('opslagbevestiging ontbreekt'); } },
    { async boekMetCodenaam() { return { status: 409, error: 'bronherstel nodig' }; } }]) {
    const r = await maak(eigenaar)({ supplierCode: 'Z', ref: 'BETAALD' });
    assert.equal(r.factuurOpen, true); assert.equal(r.factuur, null); assert.equal(r.status, undefined);
    assert.match(r.waarschuwing, /transactie blijft verwerkt/);
  }
});
test('Lidfactuur: alleen geslaagde requestcommit start de poging buiten de gesloten COW', async () => {
  const verzoek = require('../server/db/verzoekcontext'); let oproepen = 0, voltooid;
  const contexten = [], bedragen = [];
  const klaar = new Promise(resolve => { voltooid = resolve; });
  const helper = require('../server/kern/lidacties/factuur').maakFactuurVoorLid({ async boekMetCodenaam(b) {
    oproepen++; contexten.push(verzoek.huidige()); bedragen.push(b.regels[0].stuk);
    await Promise.resolve(); contexten.push(verzoek.huidige()); voltooid();
    return { ok: true, factuur: { id: 'F', nummer: 'RTG-2026-000001' } };
  } });
  const b = { supplierCode: 'Z', regels: [{ stuk: 12 }] }, weg = verzoek.nieuw();
  assert.equal((await verzoek.voer(weg, () => helper(b))).factuurOpen, true);
  assert.equal(oproepen, 0); assert.equal(weg.naCommit.length, 1);
  verzoek.sluit(weg); assert.equal(weg.naCommit.length, 0); assert.equal(oproepen, 0);
  const goed = verzoek.nieuw();
  assert.equal((await verzoek.voer(goed, () => helper(b))).factuurOpen, true);
  b.regels[0].stuk = 99; goed.verzoekGecommit = true;
  verzoek.voer(goed, () => verzoek.draaiNaCommit(goed)); verzoek.sluit(goed);
  await klaar; assert.equal(oproepen, 1); assert.deepEqual(contexten, [null, null]); assert.deepEqual(bedragen, [12]);
  await verzoek.voer(weg, () => helper(b)); assert.equal(oproepen, 1, 'afgebroken context start geen latere factuur');
});


// De bestaande echte SQLite/Pay-worker blijft eigenaar; alleen de expliciete
// bronbedragen hieronder verschillen. Er is geen nieuwe betaal- of factuurdouble.
async function kostelozeBron(d) {
  const seed = await draai(d, 'seed'), boekingen = seed.na.boekingen;
  boekingen[0].price = 0; boekingen[0].service.price = 0;
  await draai(d, 'corrupt', { key: 'boekingen', waarde: boekingen });
  return draai(d, 'corrupt', { key: 'paySaldi', waarde: { 'lid:ALFA': 0, 'extern:proefbeginstand': 0 } });
}
function kosteloos(r) {
  assert.equal(r.antwoord.ok, true); assert.equal(r.antwoord.factuurVereist, false);
  assert.equal(r.antwoord.factuurOpen, false); assert.equal(r.antwoord.factuur, null);
  assert.equal(r.na.boekingen[0].paid, true); assert.equal(r.na.boekingen[0].status, 'aangevraagd');
  assert.equal(r.na.boekingen[0].betaalClaim.fase, 'betaald');
  assert.equal(r.na.receipt.lidBevestigd, true);
  assert.equal(r.na.receipt.betaaldCenten, 0); assert.equal(r.na.receipt.bijgelegdCenten, 0);
  assert.equal(r.na.receipt.factuur, undefined);
  assert.deepEqual(r.na.facturen, []); assert.equal(r.na.teller, 0);
  assert.deepEqual(r.na.saldi, r.voor.saldi); assert.deepEqual(r.na.geld, r.voor.geld);
  assert.deepEqual(r.na.punten, r.voor.punten);
  const plan = JSON.parse(r.na.receipt.afhandeling), opdracht = plan.factuurOpdracht;
  assert.equal(opdracht.kosteloos.bedrag, 0); assert.equal(opdracht.factuur, undefined);
  assert.equal(opdracht.ref, REF); assert.equal(opdracht.idem, 'boeking:' + REF);
  assert.equal(opdracht.kosteloos.claim.poging, r.na.boekingen[0].betaalClaim.poging);
  assert.equal(plan.regels[0].gewicht, 0);
}
test('Boekingsfactuur: kosteloze nulontvangst blijft na verse workers afgewikkeld zonder geld of nummer', { timeout: 30000 }, async t => {
  const d = plek(t); await kostelozeBron(d);
  const a = await draai(d, 'pay'); kosteloos(a);
  assert.equal(a.payAanroepen, 1, 'de bestaande Pay-afhandelontvangst wordt eenmaal gebruikt');
  assert.deepEqual(a.na.geld, []); assert.equal(a.na.saldi['lid:ALFA'], 0);
  for (let i = 0; i < 2; i++) {
    const r = await draai(d, 'herstel'); kosteloos(r);
    assert.equal(r.antwoord.herhaald, true); assert.equal(r.payAanroepen, 0); assert.equal(r.meldingen, 0);
    assert.deepEqual(r.na, a.na, 'geen factuur, nummer, geld, punten of nieuwe boekingsafhandeling');
  }
});
test('Boekingsfactuur: nulherstel weigert gewijzigde ontvangstbinding zonder effect', { timeout: 60000 }, async t => {
  for (const gebrek of ['opdracht', 'bedrag', 'klant', 'zaak', 'ref', 'idem', 'claim', 'plan', 'boeking']) {
    const d = plek(t); await kostelozeBron(d); const a = await draai(d, 'pay'); kosteloos(a);
    if (gebrek === 'boeking') {
      const boekingen = a.na.boekingen; boekingen[0].price = 1;
      await draai(d, 'corrupt', { key: 'boekingen', waarde: boekingen });
    } else {
      const receipt = a.na.receipt, plan = JSON.parse(receipt.afhandeling), o = plan.factuurOpdracht;
      if (gebrek === 'opdracht') delete plan.factuurOpdracht;
      else if (gebrek === 'bedrag') o.kosteloos.bedrag = '0';
      else if (gebrek === 'claim') o.kosteloos.claim.poging = 'ander';
      else if (gebrek === 'plan') plan.regels[0].gewicht = 1;
      else o[gebrek] = 'ander';
      receipt.afhandeling = JSON.stringify(plan);
      await draai(d, 'corrupt', { key: 'payIdem', waarde: { [ONTVANGST]: receipt } });
    }
    const r = await draai(d, 'herstel');
    assert.equal(r.antwoord.factuurOpen, true, gebrek); assert.equal(r.antwoord.factuurVereist, undefined, gebrek);
    assert.equal(r.antwoord.factuurFout, 'FACTUURBEWIJS_CONFLICT', gebrek);
    assert.deepEqual(r.na, r.voor, gebrek + ': geen herstelmutatie');
    assert.equal(r.payAanroepen, 0); assert.equal(r.meldingen, 0);
  }
});
test('Boekingsfactuur: ingetrokken gezag en ontbrekend nulbewijs geven geen kosteloze bevestiging', { timeout: 30000 }, async t => {
  const d = plek(t); await kostelozeBron(d); const a = await draai(d, 'pay'); kosteloos(a);
  const nee = await draai(d, 'herstel', { gezag: false });
  assert.equal(nee.antwoord.status, 403); assert.deepEqual(nee.na, a.na);
  assert.equal(nee.payAanroepen, 0); assert.equal(nee.meldingen, 0);
  await draai(d, 'corrupt', { key: 'payIdem', waarde: {} });
  const weg = await draai(d, 'herstel');
  assert.equal(weg.antwoord.status, 409); assert.equal(weg.antwoord.factuurVereist, undefined);
  assert.deepEqual(weg.na, weg.voor); assert.equal(weg.payAanroepen, 0); assert.equal(weg.meldingen, 0);
  const boekingen = a.voor.boekingen;
  boekingen[0].betaalClaim = JSON.parse(a.na.receipt.afhandeling).factuurOpdracht.kosteloos.claim;
  await draai(d, 'corrupt', { key: 'boekingen', waarde: boekingen });
  await draai(d, 'corrupt', { key: 'payIdemAfdruk', waarde: {} });
  const pending = await draai(d, 'herstel');
  assert.equal(pending.antwoord.status, 503, 'nulprijs maakt een oude claim zonder ontvangst niet vrij');
  assert.deepEqual(pending.na, pending.voor); assert.equal(pending.payAanroepen, 0); assert.equal(pending.meldingen, 0);
});


test('Boekingsfactuur: bestaande nulontvangst hervat lokale bevestiging zonder nieuwe Pay-aanroep', { timeout: 30000 }, async t => {
  // Expliciete opgeslagen onderbrekingsstand, geen echte proceskill: de
  // nulontvangst bestaat, maar haar lokale boekingsbevestiging ontbreekt nog.
  const d = plek(t); await kostelozeBron(d); const a = await draai(d, 'pay'); kosteloos(a);
  const receipt = structuredClone(a.na.receipt), plan = JSON.parse(receipt.afhandeling), boekingen = a.voor.boekingen;
  boekingen[0].betaalClaim = plan.factuurOpdracht.kosteloos.claim;
  delete receipt.lidBevestigd;
  await draai(d, 'corrupt', { key: 'boekingen', waarde: boekingen });
  await draai(d, 'corrupt', { key: 'payIdem', waarde: { [ONTVANGST]: receipt } });
  const r = await draai(d, 'herstel'); kosteloos(r);
  assert.equal(r.payAanroepen, 0); assert.deepEqual(r.na, a.na, 'de originele ontvangst en plan bepalen de afhandeling');
  const opnieuw = await draai(d, 'herstel'); assert.deepEqual(opnieuw.na, r.na);
  assert.equal(opnieuw.payAanroepen, 0); assert.equal(opnieuw.meldingen, 0);
});
test('Boekingsfactuur: kosteloze bevestiging maakt ontbrekende factuurcollecties niet aan', { timeout: 30000 }, async t => {
  const d = plek(t); await kostelozeBron(d);
  await draai(d, 'corrupt', { key: 'facturen', wis: true });
  await draai(d, 'corrupt', { key: 'factuurTeller', wis: true });
  const r = await draai(d, 'pay');
  assert.equal(r.antwoord.ok, true); assert.equal(r.antwoord.factuurVereist, false);
  assert.equal(r.antwoord.factuurOpen, false); assert.equal(r.antwoord.factuur, null);
  assert.equal(r.na.facturen, null); assert.equal(r.na.teller, null);
  assert.deepEqual(r.na.geld, r.voor.geld); assert.deepEqual(r.na.saldi, r.voor.saldi);
  const nog = await draai(d, 'herstel'); assert.equal(nog.antwoord.herhaald, true);
  assert.deepEqual(nog.na, r.na); assert.equal(nog.payAanroepen, 0); assert.equal(nog.meldingen, 0);
});

test('Boekingsfactuur: nulherstel breekt geweigerd gezag of binding af voor commit en publicatie', { timeout: 30000 }, async t => {
  // Echte SQLite-nulontvangst en echte herstel-/Pay-lezer. Alleen de wachtende
  // poort is een protocolfixture: ELK normaal callbackresultaat commit, ook error.
  // Dit is geen fysieke PostgreSQL-proef of bewijs van gelijktijdige workers.
  const d = plek(t); await kostelozeBron(d); const a = await draai(d, 'pay'); kosteloos(a);
  for (const geval of ['gezag', 'binding', 'geldig', 'opslagfout']) {
    let actueel = true, startPoort, hervat;
    const begonnen = new Promise(resolve => { startPoort = resolve; });
    const wacht = new Promise(resolve => { hervat = resolve; });
    const bron = { boekingen: structuredClone(a.na.boekingen), payIdem: { [ONTVANGST]: structuredClone(a.na.receipt) },
      payIdemAfdruk: { [ONTVANGST]: 'zaakbetaling|ALFA|' + ZAAK + '|0|0' } };
    let publicatie = structuredClone(bron);
    const effecten = { commit: 0, publicatie: 0, rollback: 0 };
    const pay = require('../server/kern/pay/zaakbetaling')({ schoon: x => x, d: () => bron });
    const helper = require('../server/kern/lidacties/factuur').maakBoekingFactuur(null, {
      pay, liveCodename: () => 'ALFA',
      async bewerkCollectie(vorm, werk, opties) {
        assert.deepEqual(require('./lib/vaste-poort').gewoon(vorm), { boekingen: 'lijst', payIdem: 'kaart', payIdemAfdruk: 'kaart' });
        assert.equal(opties.duurzaam, true); startPoort(); await wacht;
        const w = structuredClone(bron);
        try {
          const r = werk(w);
          if (geval === 'opslagfout') throw Error('gecontroleerde opslagfout');
          effecten.commit++; publicatie = w; effecten.publicatie++;
          return r;
        } catch (e) { effecten.rollback++; throw e; }
      }
    });
    const herstel = helper.herstel({ key: KLANT, tier: 'business' }, a.na.boekingen[0], { actueel: () => actueel });
    await begonnen;
    if (geval === 'gezag') actueel = false;
    if (geval === 'binding') bron.boekingen[0].customerKey = 'andere-klant';
    const voor = structuredClone(bron), gepubliceerd = structuredClone(publicatie);
    hervat();
    if (geval === 'opslagfout') await assert.rejects(herstel, /gecontroleerde opslagfout/);
    else {
      const r = await herstel;
      if (geval === 'geldig') assert.equal(r.factuurVereist, false);
      else { assert.equal(r.status, geval === 'gezag' ? 403 : 409); assert.ok(r.error); }
    }
    assert.deepEqual(bron, voor, geval + ': geen bronmutatie');
    assert.deepEqual(publicatie, gepubliceerd, geval + ': geen gewijzigde publicatie');
    assert.deepEqual(effecten, geval === 'geldig' ? { commit: 1, publicatie: 1, rollback: 0 }
      : { commit: 0, publicatie: 0, rollback: 1 }, geval);
  }
});

// Op PostgreSQL staat het geld bij de factuurstap nog in het verzoek zelf; daar volgt de factuur pas na de vastlegging.
test('Boekingsfactuur: binnen een PostgreSQL-verzoek blijft een factuur open, behalve waar niets te factureren valt', async () => {
  const helper = require('../server/kern/lidacties/factuur').maakBoekingFactuur(null, {});
  const rond = price => helper.afronden({ key: KLANT }, { ref: REF, price }, { actueel: () => true }, true);
  assert.deepEqual(await rond(0), { factuurVereist: false, factuurOpen: false, factuur: null });
  const open = await rond(24.2);
  assert.equal(open.factuurOpen, true); assert.equal(open.factuurVereist, undefined); assert.match(open.waarschuwing, /nog niet bevestigd/);
});

test('Boekingsfactuur: nulontvangst weigert extra lokale effecten voor punten of boekingsmutatie', { timeout: 60000 }, async t => {
  const d = plek(t); await kostelozeBron(d); const a = await draai(d, 'pay'); kosteloos(a);
  for (const gebrek of ['sparen', 'puntenKorting', 'regieKorting', 'fooi', 'extra', 'claim', 'status',
    'oorspronkelijke-status', 'plan-korting', 'plan-voordeel', 'plan-fooi']) {
    // De geldontvangst bestaat, maar de lokale bevestiging ontbreekt. Alleen
    // het opgeslagen plan wordt gewijzigd; de echte claim blijft de originele.
    const receipt = structuredClone(a.na.receipt), plan = JSON.parse(receipt.afhandeling);
    const boekingen = structuredClone(a.voor.boekingen);
    boekingen[0].betaalClaim = structuredClone(plan.factuurOpdracht.kosteloos.claim);
    delete receipt.lidBevestigd;
    const regel = plan.regels[0];
    if (gebrek === 'sparen') regel.sparen = 10;
    else if (gebrek === 'extra') regel.na.ongewenstBoekingsveld = 'niet toepassen';
    else if (gebrek === 'claim') regel.na.betaalClaim.poging = 'andere-poging';
    else if (gebrek === 'status') regel.na.status = 'afgerond';
    else if (gebrek === 'oorspronkelijke-status') plan.factuurOpdracht.kosteloos.status = 'bevestigd';
    else if (gebrek.startsWith('plan-')) plan[gebrek.slice(5)] = 10;
    else regel.na[gebrek] = 10;
    receipt.afhandeling = JSON.stringify(plan);
    await draai(d, 'corrupt', { key: 'boekingen', waarde: boekingen });
    await draai(d, 'corrupt', { key: 'payIdem', waarde: { [ONTVANGST]: receipt } });
    const r = await draai(d, 'herstel');
    assert.equal(r.antwoord.status, 409, gebrek); assert.equal(r.antwoord.code, 'BETAALBEWIJS_CONFLICT', gebrek);
    assert.equal(r.antwoord.factuurVereist, undefined, gebrek);
    assert.deepEqual(r.na, r.voor, gebrek + ': geen punten, boekingsmutatie, ontvangstbevestiging of factuur');
    assert.equal(r.na.boekingen[0].paid, false); assert.equal(r.na.boekingen[0].betaalClaim.fase, 'betaling');
    assert.equal(r.na.receipt.lidBevestigd, undefined);
    assert.equal(r.payAanroepen, 0); assert.equal(r.meldingen, 0);
  }
});

test('Boekingsfactuur: kosteloze herhaling bewaart een later bevestigde afspraakstatus', { timeout: 30000 }, async t => {
  const d = plek(t); await kostelozeBron(d); const a = await draai(d, 'pay'); kosteloos(a);
  // Expliciete latere bronstand; deze fixture voert geen zaak-statusroute uit.
  const boekingen = structuredClone(a.na.boekingen); boekingen[0].status = 'bevestigd';
  await draai(d, 'corrupt', { key: 'boekingen', waarde: boekingen });
  const r = await draai(d, 'herstel');
  assert.equal(r.antwoord.ok, true); assert.equal(r.antwoord.herhaald, true);
  assert.equal(r.antwoord.factuurVereist, false); assert.equal(r.antwoord.factuurOpen, false);
  assert.equal(r.na.boekingen[0].status, 'bevestigd'); assert.deepEqual(r.na, r.voor);
  assert.equal(r.payAanroepen, 0); assert.equal(r.meldingen, 0);
});
