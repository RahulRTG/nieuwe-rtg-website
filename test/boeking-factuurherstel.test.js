/* BEWIJS: echte Pay-grootboekbetaling uit gecontroleerd beginsaldo, SQLite,
   verse processen en SIGKILL rond de factuurcommit. Geen HTTP/provider- of
   stroomuitvalbewijs. Berichten zijn tellende doubles; hun afwezigheid bij
   herstel wordt afzonderlijk getoetst. Geen oude paid-facturen reconstrueren. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { start, draai, REF, ONTVANGST } = require('./lib/factuur-herstelkind');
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
