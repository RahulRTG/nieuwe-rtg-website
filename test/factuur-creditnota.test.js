'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { maakFacturatie } = require('../server/kern/facturatie');
// Gecontroleerde collectiepoort: werk op een kopie, publiceer uitsluitend na
// een geslaagde synchrone callback. Dit is geen fysieke opslagproef.
async function wereld(regels = [{ omschrijving: 'Dienst', aantal: 1, stuk: 121, btw: 21 }], betaald = false) {
  const db = { data: { facturen: [], factuurTeller: 0, suppliers: [{ code: 'S', name: 'S' }, { code: 'K', name: 'K' }] } };
  let beschikbaar = true, inPoort = false;
  const bewerkCollectie = (vorm, werk, opties) => {
    assert.deepEqual(vorm, { facturen: 'lijst', factuurTeller: 'teller', suppliers: 'lijst' });
    assert.deepEqual(opties, { duurzaam: true });
    if (!beschikbaar) return { status: 503, error: 'De gecontroleerde collectiepoort is niet beschikbaar.' };
    const waarden = JSON.parse(JSON.stringify(db.data));
    let uit;
    try {
      inPoort = true;
      uit = werk(waarden, { bestaat: { facturen: true, factuurTeller: true, suppliers: true } });
      assert.equal(typeof uit?.then, 'undefined', 'het nummerwerk blijft synchroon');
    } finally { inPoort = false; }
    db.data = waarden;
    return uit;
  };
  const k = maakFacturatie({ db, save() {}, crypto, bewerkCollectie,
    findSupplier: code => db.data.suppliers.find(s => s.code === code), inBundel: () => inPoort });
  const id = (await k.boek({ soort: 'dienst', verkoperCode: 'S', koper: { supplierCode: 'K', naam: 'Koper' }, regels, betaald })).factuur.id;
  const body = { factuurId: id, verkoperCode: 'S', actor: 'persoon', reden: 'Afgesproken correctie' };
  const voorbeeld = b => k.creditnotaVoorbeeld({ ...body, ...b });
  const crediteer = b => k.metCollecties({}, {}, (_w, motor) => motor.crediteerInBundel(b));
  const afwikkel = b => k.metCollecties({}, {}, (_w, motor) => motor.afwikkelInBundel(b));
  const credit = b => { const p = voorbeeld(b); return crediteer({ ...body, ...b, akkoord: true, bronVersie: p.bronVersie }); };
  const opgave = b => afwikkel({ ...body, versie: k.afwikkeling(k.vind(id)).versie, datum: new Date().toISOString().slice(0, 10), referentie: crypto.randomUUID(), ...b });
  return { db, k, get f() { return k.vind(id); }, body, voorbeeld, credit, crediteer, afwikkel, opgave,
    duurzaam: b => { beschikbaar = b; } };
}
test('deelcredits houden nummer, bronbedragen en cumulatieve btw exact; volledige correctie sluit op nul', async () => {
  const a = await wereld([{ omschrijving: 'Kleine post', aantal: 1, stuk: .03, btw: 21 }, { omschrijving: 'Andere post', aantal: 1, stuk: 1.09, btw: 9 }]);
  const bron = JSON.stringify({ regels: a.f.regels, totaal: a.f.totaal, btw: a.f.btwBedrag });
  const ids = new Set([a.f.id]), nummers = new Set([a.f.nummer]);
  for (let i = 0; i < 3; i++) {
    const r = (await a.credit({ creditregels: [{ bronRegel: 0, bedragMinor: 1 }] })); assert.equal(r.ok, true, JSON.stringify(r));
    ids.add(r.factuur.id); nummers.add(r.factuur.nummer);
    assert.equal(r.factuur.totaal, -.01); assert.equal(r.factuur.creditVan.id, a.f.id);
  }
  const rest = (await a.credit({ creditregels: [{ bronRegel: 1, bedragMinor: 109 }] })); assert.equal(rest.ok, true);
  assert.equal(rest.afwikkeling.openMinor, 0); assert.equal(rest.afwikkeling.terugTeBetalenMinor, 0);
  assert.equal(a.f.betaald, true); assert.equal(ids.size, 4); assert.equal(nummers.size, 4);
  assert.equal(JSON.stringify({ regels: a.f.regels, totaal: a.f.totaal, btw: a.f.btwBedrag }), bron);
  assert.equal(a.db.data.facturen.reduce((n, f) => n + Math.round(f.totaal * 100), 0), 0);
  const telling = require('../server/kern/fiscaal/btwtelling').maakBtwTelling({ db: a.db });
  const t = telling.telFacturen('S', { van: '0000-01-01', tot: '9999-12-31' });
  assert.equal(t.verkoopSom, 0); assert.equal(t.verkoopKoppen, 0);
  assert.equal(telling.telFacturen('K', { van: '0000-01-01', tot: '9999-12-31' }).voorbelasting, 0);
  assert.equal((await a.credit({ creditregels: [{ bronRegel: 0, bedragMinor: 1 }] })).status, 409);
});
test('credit na deelontvangst wordt uitgaande terugbetaling; herstel behoudt de oorspronkelijke historie', async () => {
  const a = await wereld(), datum = new Date().toISOString().slice(0, 10);
  const ontvangen = (await a.opgave({ soort: 'ontvangst', bedragMinor: 4000 })); assert.equal(ontvangen.ok, true);
  const r = (await a.credit({ creditregels: [{ bronRegel: 0, bedragMinor: 12100 }], terugbetaalDatum: datum }));
  assert.equal(r.afwikkeling.openMinor, 0); assert.equal(r.afwikkeling.terugTeBetalenMinor, 4000); assert.equal(a.f.betaald, false);
  a.db.data.suppliers = [{ code: 'S' }, { code: 'K' }];
  const deb = require('../server/kern/onderneming/debiteuren')({ db: a.db });
  const cred = require('../server/kern/onderneming/crediteuren')({ db: a.db });
  assert.equal(deb.debiteuren({ supplierCode: 'S' }).bedrag, 0);
  assert.equal(cred.crediteuren({ supplierCode: 'S' }).bedrag, 40);
  assert.equal(deb.debiteuren({ supplierCode: 'K' }).bedrag, 40);
  assert.equal(cred.crediteuren({ supplierCode: 'K' }).bedrag, 0);
  const kas = require('../server/kern/onderneming/kas')({ save() {} }).kas13Weken({}, deb.debiteuren({ supplierCode: 'S' }), cred.crediteuren({ supplierCode: 'S' }));
  assert.equal(kas.weken[0].uitgaand, 40);
  assert.equal((await a.opgave({ soort: 'terugbetaling', bedragMinor: 4001 })).status, 400);
  const terug = (await a.opgave({ soort: 'terugbetaling', bedragMinor: 4000, referentie: 'BANK-TERUG' }));
  assert.equal(terug.afwikkeling.terugTeBetalenMinor, 0); assert.equal(a.f.betaald, true);
  assert.equal((await a.opgave({ soort: 'herstel', correctieVan: ontvangen.afwikkeling.historie[0].id })).status, 409);
  assert.equal((await a.opgave({ soort: 'herstel', correctieVan: terug.afwikkeling.historie.at(-1).id })).afwikkeling.terugTeBetalenMinor, 4000);
  assert.equal((await a.opgave({ soort: 'herstel', correctieVan: ontvangen.afwikkeling.historie[0].id })).afwikkeling.saldoMinor, 0);
  assert.equal(a.f.afwikkelingen.length, 5);
});
test('een eerder betaald genoteerde factuur bewaart de benoemde beginstand en vraagt terugbetaaldatum', async () => {
  const a = await wereld(undefined, true), creditregels = [{ bronRegel: 0, bedragMinor: 2100 }];
  assert.equal(a.voorbeeld({ creditregels }).status, 400);
  const r = (await a.credit({ creditregels, terugbetaalDatum: '2027-01-01' }));
  assert.equal(r.afwikkeling.terugTeBetalenMinor, 2100);
  assert.equal(r.afwikkeling.beginstand.ontvangenMinor, 12100);
  assert.equal(r.afwikkeling.beginstand.bron, 'bestaande-betaalnotitie');
  assert.equal(a.k.factuurBetaald(r.factuur.id, 'S', false).status, 409);
  assert.equal((await a.afwikkel({ ...a.body, factuurId: r.factuur.id })).status, 409);
});
test('gewijzigde bron, actor, reden, doublures en ontbrekende duurzame bundel maken geen credit', async () => {
  const a = await wereld(), creditregels = [{ bronRegel: 0, bedragMinor: 100 }], b = { ...a.body, creditregels };
  const p = a.voorbeeld({ creditregels }); assert.equal(p.ok, true);
  for (const extra of [{ actor: 'ander' }, { reden: 'andere correctie' }, { verkoperCode: 'K' }, { bronVersie: 'oud' }, { akkoord: false }])
    assert.ok((await a.crediteer({ ...b, akkoord: true, bronVersie: p.bronVersie, ...extra })).error);
  assert.equal(a.voorbeeld({ creditregels: [...creditregels, ...creditregels] }).status, 400);
  assert.equal(a.voorbeeld({ creditregels: [{ bronRegel: 0, bedragMinor: 12101 }] }).status, 409);
  a.duurzaam(false); assert.equal((await a.credit({ creditregels })).status, 503); a.duurzaam(true);
  (await a.opgave({ soort: 'betwisting', bedragMinor: 100 }));
  assert.equal((await a.crediteer({ ...b, akkoord: true, bronVersie: p.bronVersie })).status, 409);
  assert.equal(a.db.data.facturen.length, 1);
  assert.equal(a.db.data.factuurTeller, 1, 'alle geweigerde credits laten de teller intact');
});
test('negatieve btw neemt ook op een afrondgrens exact de oorspronkelijke centen terug', () => {
  const { btwCenten } = require('../server/kern/afgeleid');
  for (const tarief of [0, 9, 20, 21, 100]) for (let c = 1; c < 500; c++)
    assert.equal(btwCenten(c / 100, tarief) + btwCenten(-c / 100, tarief), 0);
});
test('een creditnota-PDF behoudt alle regels, de volledige reden en geldige pagina- en xrefverwijzingen', () => {
  const { transactieFactuur } = require('../server/kern/factuur');
  const f = { documentSoort: 'creditnota', nummer: 'RTG-C1', creditVan: { nummer: 'RTG-F1' }, datum: '2026-12-12',
    verkoper: { naam: 'Verkoper' }, koper: { naam: 'Koper' }, reden: 'Afgesproken correctie. '.repeat(20) + 'Einde reden',
    totaal: -60, subtotaal: -60, btwBedrag: 0,
    regels: Array.from({ length: 60 }, (_, i) => ({ omschrijving: 'Regelnummer-' + i + ': ' + 'uitgebreide omschrijving '.repeat(4), aantal: 1, stuk: -1, incl: -1 })) };
  const s = transactieFactuur(f).toString('latin1');
  assert.ok(s.includes('/Count 8')); assert.ok(s.includes('Einde reden'));
  for (let i = 0; i < 60; i++) assert.ok(s.includes('Regelnummer-' + i + ':'), 'factuurregel ' + i + ' ontbreekt');
  const xref = Number(s.match(/startxref\n(\d+)/)[1]); assert.equal(s.slice(xref, xref + 4), 'xref');
  const offsets = s.slice(xref).match(/\d{10} 00000 n/g);
  offsets.forEach((v, i) => assert.ok(s.slice(Number(v.slice(0, 10))).startsWith((i + 1) + ' 0 obj')));
  for (const [, y] of s.matchAll(/\d+ (\d+) Td/g)) assert.ok(Number(y) >= 20 && Number(y) <= 820);
});
/* akkoord telt alleen als eigen veld van de invoer (kern/facturatie/
   creditnota.js). Een akkoord die ERBIJ hangt aan Object.prototype, als gewoon
   veld of als getter, boekt geen creditnota: 409, geen tweede factuur en geen
   afwikkeling. Een eigen 'ja' geeft hetzelfde; een eigen true boekt wel. */
test('een akkoord die ERBIJ hangt aan Object.prototype boekt geen creditnota', async () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const a = await wereld(), b = { ...a.body, creditregels: [{ bronRegel: 0, bedragMinor: 100 }] };
    const invoer = { ...b, bronVersie: a.k.creditnotaVoorbeeld(b).bronVersie };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let poging;
    try { poging = a.crediteer(invoer); } finally { delete Object.prototype.akkoord; }
    const r = await poging;
    assert.deepEqual([r.status, (await a.crediteer({ ...invoer, akkoord: 'ja' })).status, a.db.data.facturen.length, (a.f.afwikkelingen || []).length], [409, 409, 1, 0]);
    assert.equal((await a.crediteer({ ...invoer, akkoord: true })).ok, true);
    assert.equal(a.db.data.facturen.length, 2);
  }
});
