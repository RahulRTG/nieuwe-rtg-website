'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { maakFacturatie } = require('../server/kern/facturatie');
const vast = require('./lib/vaste-poort');
// Gecontroleerde collectiepoort: werk op een kopie, publiceer uitsluitend na
// een geslaagde synchrone callback. Dit is geen fysieke opslagproef.
async function wereld(regels = [{ omschrijving: 'Dienst', aantal: 1, stuk: 121, btw: 21 }], betaald = false) {
  const db = { data: { facturen: [], factuurTeller: 0, suppliers: [{ code: 'S', name: 'S' }, { code: 'K', name: 'K' }] } };
  let beschikbaar = true, inPoort = false;
  const bewerkCollectie = (vorm, werk, opties) => {
    assert.deepEqual(vast.gewoon(vorm), { facturen: 'lijst', factuurTeller: 'teller', suppliers: 'lijst' });
    assert.deepEqual(opties, { duurzaam: true });
    if (!beschikbaar) return { status: 503, error: 'De gecontroleerde collectiepoort is niet beschikbaar.' };
    const waarden = vast.bevries(vorm, JSON.parse(JSON.stringify(db.data)));
    let uit;
    try {
      inPoort = true;
      uit = werk(waarden, { bestaat: { facturen: true, factuurTeller: true, suppliers: true } });
      assert.equal(typeof uit?.then, 'undefined', 'het nummerwerk blijft synchroon');
    } finally { inPoort = false; }
    db.data = vast.los(vorm, waarden);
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
  const zaakVan = o => a.db.data.suppliers.find(s => s.code === o.supplierCode);   // de zaak van een beheerder, zoals kern/onderneming/zaakband.js hem geeft
  const deb = require('../server/kern/onderneming/debiteuren')({ db: a.db, zaakVan });
  const cred = require('../server/kern/onderneming/crediteuren')({ db: a.db, zaakVan });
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
/* DE STAND VAN EEN FACTUUR (kern/facturatie/stand.js) komt uit het saldo en niet uit `betaald`. Dat
   veld is na een volledige creditnota waar zonder dat iemand betaalde, en onwaar zodra de klant geld
   terugkrijgt: die las dan "te betalen uiterlijk". De zaak, het lid en de pdf lezen dezelfde stand. */
test('zaak, lid en pdf geven dezelfde stand: open, deels open, betaald, geld terug en verrekend', async () => {
  const { transactieFactuur } = require('../server/kern/factuur');
  const heel = { creditregels: [{ bronRegel: 0, bedragMinor: 12100 }] };
  const maak = async (betaald, methode = 'factuur') => {
    const a = await wereld(undefined, betaald);
    a.f.koper.key = 'lid'; a.f.methode = methode; a.f.vervaldatum = '2027-01-10';
    const uit = l => l.find(x => x.id === a.f.id).stand;
    a.stand = () => { const s = uit(a.k.voorSupplier('S').verkocht);
      assert.deepEqual([uit(a.k.voorSupplier('K').gekocht), uit(a.k.voorLid('lid').facturen)], [s, s], 'koper en verkoper krijgen dezelfde stand');
      return s; };
    a.pdf = () => [...transactieFactuur(a.f).toString('latin1').matchAll(/\(((?:Te betalen|Nog open|Op rekening|Betaling|Betaald|Koper krijgt|uiterlijk|Verrekend)[^)]*)\)/g)].map(m => m[1]);
    return a;
  };
  const open = await maak(false);
  assert.deepEqual([open.stand().wat, open.stand().bedrag, open.stand().deels, open.stand().uiterlijk], ['open', 121, false, '2027-01-10']);
  assert.deepEqual(open.pdf(), ['Te betalen uiterlijk 2027-01-10']);
  await open.opgave({ soort: 'ontvangst', bedragMinor: 4000 });
  assert.deepEqual([open.stand().wat, open.stand().bedrag, open.stand().deels], ['open', 81, true]);
  assert.deepEqual(open.pdf(), ['Nog open: EUR 81,00', 'Te betalen uiterlijk 2027-01-10']);

  const betaald = await maak(true);
  assert.deepEqual(betaald.stand(), { wat: 'betaald', direct: false });
  assert.deepEqual(betaald.pdf(), ['Op rekening, betaald'], 'de pdf van een betaalde factuur vraagt niet nog eens om geld');
  assert.equal((await betaald.credit({ ...heel, terugbetaalDatum: '2027-02-01' })).ok, true);
  assert.equal(betaald.f.betaald, false, '`betaald` blijft wat het was: andere lezers rekenen erop');
  assert.deepEqual(betaald.stand(), { wat: 'terug', bedrag: 121, uiterlijk: '2027-02-01' });
  assert.deepEqual(betaald.pdf(), ['Koper krijgt EUR 121,00 terug', 'uiterlijk 2027-02-01']);
  await betaald.opgave({ soort: 'terugbetaling', bedragMinor: 12100 });
  assert.deepEqual(betaald.stand(), { wat: 'verrekend' }, 'het geld is terug, dus er is niets betaald');

  const nooit = await maak(false);
  assert.equal((await nooit.credit(heel)).ok, true);
  assert.equal(nooit.f.betaald, true);
  assert.deepEqual(nooit.stand(), { wat: 'verrekend' }, 'nooit betaald en helemaal gecrediteerd is niet "betaald"');
  assert.deepEqual(nooit.pdf(), ['Verrekend met een creditnota']);

  const deel = await maak(true);
  await deel.credit({ creditregels: [{ bronRegel: 0, bedragMinor: 2100 }], terugbetaalDatum: '2027-02-01' });
  assert.deepEqual([deel.stand().wat, deel.stand().bedrag], ['terug', 21]);
  await deel.opgave({ soort: 'terugbetaling', bedragMinor: 2100 });
  assert.deepEqual(deel.stand(), { wat: 'betaald', direct: false }, 'wat er na de creditnota over is, is betaald');

  const pin = await maak(true, 'pin');
  assert.deepEqual(pin.stand(), { wat: 'betaald', direct: true }, 'de betaalwijze zegt het al');
  assert.deepEqual(pin.pdf(), ['Betaling: pin']);
  await pin.credit({ ...heel, terugbetaalDatum: '2027-02-01' });
  assert.equal(pin.stand().wat, 'terug');

  const zonder = await maak(false, null);
  assert.deepEqual(zonder.pdf(), ['Te betalen uiterlijk 2027-01-10'], 'ook een factuur zonder betaalwijze zegt tot wanneer');
  const oud = await maak(false); delete oud.f.betaald; delete oud.f.vervaldatum;
  assert.equal(oud.stand(), null, 'over een factuur van voor de betaalstand geen uitspraak');
  assert.deepEqual(oud.pdf(), ['Betaling: factuur']);
  const nota = nooit.db.data.facturen.find(x => x.documentSoort === 'creditnota');
  assert.equal(nooit.k.publiek(nota).stand, null, 'een creditnota is zelf geen vordering');
});
/* De koper meldt dat hij voldaan heeft (kern/facturatie/koperopgave.js). Dat is zijn opgave en geen
   betaling: de factuur draagt het moment en blijft openstaan tot de verkoper hem afboekt. */
test('de koper meldt voldaan: de factuur draagt het moment, blijft open, en alleen de verkoper boekt af', async () => {
  const a = await wereld(), gemeld = () => a.k.voorSupplier('S').verkocht.find(x => x.id === a.f.id).stand.voldaanGemeld;
  assert.equal(gemeld(), null);
  for (const [id, code] of [['bestaat-niet', 'K'], [a.f.id, 'S'], [a.f.id, ''], [a.f.id, undefined]]) assert.equal(a.k.koperMeldtVoldaan(id, code), false, id + ' ' + code);
  assert.equal(a.f.koperVoldaanOp, undefined, 'een ander dan de koper meldt niets');
  assert.equal(a.k.koperMeldtVoldaan(a.f.id, 'K'), true);
  const op = a.f.koperVoldaanOp;
  assert.equal(new Date(op).toISOString(), op, 'een volledige tijd');
  assert.equal(a.f.betaald, false); assert.equal(a.f.betaaldAt, null);
  assert.equal(gemeld(), require('../server/kern/tijdzone').datumVan(op), 'het scherm krijgt de dag');
  assert.equal(a.k.voorSupplier('S').verkocht.find(x => x.id === a.f.id).stand.wat, 'open');
  assert.equal(a.k.koperMeldtVoldaan(a.f.id, 'K'), false, 'nog een keer melden verandert niets');
  assert.equal(a.f.koperVoldaanOp, op);
  assert.equal(a.k.factuurBetaald(a.f.id, 'S', true).ok, true, 'de gewone afboeking kan gewoon');
  assert.equal(gemeld(), undefined, 'afgeboekt: de melding heeft zijn werk gedaan');
  assert.equal(a.k.factuurBetaald(a.f.id, 'S', false).ok, true);
  assert.deepEqual([a.f.betaald, gemeld()], [false, null], '"Toch niet betaald": de verkoper keek en het geld is er niet, dus de melding vervalt');
  const c = await wereld(); await c.credit({ creditregels: [{ bronRegel: 0, bedragMinor: 100 }] });
  assert.equal(c.k.koperMeldtVoldaan(c.db.data.facturen.find(x => x.documentSoort === 'creditnota').id, 'K'), false, 'een creditnota wordt niet voldaan');
});
/* Tot 27 december 2026 kon niemand een melding weerspreken: de factuur bleef "de koper meldt voldaan"
   zeggen, en de Invoice Chaser sloeg hem voorgoed over. */
test('de verkoper weerspreekt de melding, ook op een open factuur en ook als Werk OS de historie bijhoudt', async () => {
  const a = await wereld(), stand = () => a.k.voorSupplier('S').verkocht.find(x => x.id === a.f.id).stand;
  a.k.koperMeldtVoldaan(a.f.id, 'K');
  assert.equal(a.k.factuurBetaald(a.f.id, 'K', false).status, 403, 'de koper zelf niet');
  assert.deepEqual(a.k.factuurBetaald(a.f.id, 'S', false), { status: 200, ok: true, betaald: false });
  assert.deepEqual([stand().wat, stand().voldaanGemeld], ['open', null]);
  assert.equal(a.k.factuurBetaald(a.f.id, 'S', false).ongewijzigd, true, 'een tweede klik verandert niets');
  await a.opgave({ soort: 'ontvangst', bedragMinor: 4000 });
  assert.equal(a.k.koperMeldtVoldaan(a.f.id, 'K'), true, 'een nieuwe melding telt weer');
  assert.equal(a.k.factuurBetaald(a.f.id, 'S', true).status, 409, 'afboeken met een historie blijft in Werk OS');
  assert.equal(a.k.factuurBetaald(a.f.id, 'S', false).ok, true, 'de melding weerspreken boekt niets, dus dat kan hier');
  assert.deepEqual([stand().bedrag, stand().voldaanGemeld, a.f.afwikkelingen.length], [81, null, 1]);
});
/* De datum en de vervaldag kwamen van de UTC-klok en het nummer van de klok hier (tot 27 december 2026): een factuur
   van nieuwjaarsnacht heette RTG-2027-000001 en droeg 31 december 2026, en 1 april viel in het kwartaal ervoor. */
test('net na middernacht dragen nummer, datum, vervaldag en creditnota dezelfde dag, en de btw telt in dat kwartaal', async (t) => {
  for (const [moment, dag, vervalt, jaar, kwartaal] of [
    ['2026-12-31T23:30:00.000Z', '2027-01-01', '2027-01-15', '2027', { van: '2027-01-01', tot: '2027-03-31' }],
    ['2027-03-31T22:30:00.000Z', '2027-04-01', '2027-04-15', '2027', { van: '2027-04-01', tot: '2027-06-30' }],
    ['2027-10-30T22:30:00.000Z', '2027-10-31', '2027-11-14', '2027', { van: '2027-10-01', tot: '2027-12-31' }],
    ['2026-12-31T22:59:00.000Z', '2026-12-31', '2027-01-14', '2026', { van: '2026-10-01', tot: '2026-12-31' }],
    ['2027-01-04T11:00:00.000Z', '2027-01-04', '2027-01-18', '2027', { van: '2027-01-01', tot: '2027-03-31' }]]) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse(moment) });
    try {
      const a = await wereld();
      assert.deepEqual([a.f.nummer, a.f.datum, a.f.vervaldatum, a.f.at], ['RTG-' + jaar + '-000001', dag, vervalt, moment], moment);
      const telling = require('../server/kern/fiscaal/btwtelling').maakBtwTelling({ db: a.db });
      assert.equal(telling.telFacturen('S', kwartaal).verkoopAantal, 1, moment + ': in het kwartaal van die dag');
      const c = (await a.credit({ creditregels: [{ bronRegel: 0, bedragMinor: 100 }] })).factuur;
      assert.deepEqual([c.nummer, c.datum, c.at], ['RTG-' + jaar + '-000002', dag, moment], moment + ': de creditnota ook');
    } finally { t.mock.timers.reset(); }
  }
});
/* De lijst van een zaak hield op bij de nieuwste 500, en elke kassabon is een factuur: bij een drukke zaak was een open
   factuur na een week nergens meer te vinden, en de omzet erboven telde er 500 (tot 27 december 2026). */
test('een open factuur, geld terug en wat net is afgeboekt blijven in de lijst, hoe oud ook; de tellers tellen alles', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-02T10:00:00.000Z') });
  const a = await wereld(), boek = async (o) => a.k.vind((await a.k.boek({ verkoperCode: 'S', koper: { naam: 'Klant' }, regels: [{ omschrijving: 'x', aantal: 1, stuk: 121, btw: 21 }], ...o })).factuur.id);
  const terug = await boek({ methode: 'factuur', betaald: true }), betaald = await boek({ methode: 'factuur', betaald: true }), afgeboekt = await boek({ methode: 'factuur' });
  assert.equal((await a.crediteer((() => { const b = { ...a.body, factuurId: terug.id, creditregels: [{ bronRegel: 0, bedragMinor: 12100 }], terugbetaalDatum: '2026-12-01' };
    return { ...b, akkoord: true, bronVersie: a.k.creditnotaVoorbeeld(b).bronVersie }; })())).ok, true);
  t.mock.timers.setTime(Date.parse('2026-12-20T10:00:00.000Z'));
  for (let i = 0; i < 520; i++) await boek({ methode: 'pin' });
  const in500 = () => a.k.voorSupplier('S'), staat = (f) => in500().verkocht.some((x) => x.id === f.id);
  assert.deepEqual([staat(a.f), staat(terug), staat(betaald), staat(afgeboekt)], [true, true, false, true], 'open en geld terug wel, lang geleden betaald niet');
  const r = in500();
  assert.deepEqual(r.verkocht.map((f) => f.at), r.verkocht.map((f) => f.at).slice().sort().reverse(), 'nieuwste eerst, zoals altijd');
  assert.deepEqual(r.verkocht.slice(-3).map((f) => f.id), [afgeboekt.id, terug.id, a.f.id]);
  assert.deepEqual([r.stats.verkocht, r.stats.omzet, r.stats.btwAfdracht], [525, 524 * 121 - 121, 524 * 21 - 21], 'vijf losse stukken en 520 bonnen');

  /* Wie net op Betaald drukte, moet het nog kunnen terugdraaien. Na een week is hij afgehandeld. */
  assert.equal(a.k.factuurBetaald(afgeboekt.id, 'S', true).ok, true);
  assert.equal(staat(afgeboekt), true, 'net afgeboekt staat er nog');
  t.mock.timers.setTime(Date.parse('2026-12-28T10:00:01.000Z'));
  assert.equal(staat(afgeboekt), false);
  /* Bij de koper hetzelfde: zijn open rekening zakt niet weg onder zijn andere inkoop. */
  for (let i = 0; i < 501; i++) await boek({ koper: { supplierCode: 'K', naam: 'Koper' }, methode: 'pin' });
  assert.equal(a.k.voorSupplier('K').gekocht.some((x) => x.id === a.f.id), true);
  assert.equal(a.k.voorSupplier('K').stats.gekocht, 502);
});
