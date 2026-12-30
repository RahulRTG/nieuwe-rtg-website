'use strict';
/* Onafhankelijke contractproeven met seriële copy-on-write testopslag en een
   expliciet gesimuleerde Pay-poort. Dit is geen bewijs van leverancier-, PSP-,
   browser-, PostgreSQL- of operationele productieacceptatie. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakReisketen } = require('../server/kern/reisbureau-keten');
const { hash } = require('../server/kern/reisbureau-ketencontract');

const lid = { actorRef: 'user-17' };
const anderLid = { actorRef: 'user-18' };
const kantoor = { org: 'rtg', actorRef: 'user-90', role: 'kantoor' };
const bureau = { org: 'ORG-BUREAU', supplierCode: 'BUREAU', actorRef: 'user-91', role: 'manager' };
const hotel = { org: 'ORG-HOTEL', supplierCode: 'HOTEL', actorRef: 'user-92', role: 'manager' };
const transfer = { org: 'ORG-TRANSFER', supplierCode: 'TRANSFER', actorRef: 'user-93', role: 'manager' };
const clone = value => structuredClone(value);

function huis(commerceVan) {
  let data = { reisAanvragen: [{ ref: 'LEGACY', customerKey: lid.actorRef, codename: 'oude-reiziger' }] };
  let queue = Promise.resolve(), failPublish = null, tijd = '2026-11-11T10:00:00.000Z', teller = 0;
  const bronnen = new Map([
    ['BUREAU', { org: bureau.org, supplierCode: 'BUREAU', naam: 'Zelfstandig Reisbedrijf' }],
    ['HOTEL', { org: hotel.org, supplierCode: 'HOTEL', naam: 'Zelfstandige accommodatie' }],
    ['TRANSFER', { org: transfer.org, supplierCode: 'TRANSFER', naam: 'Zelfstandig vervoer' }]
  ]);
  const selecteer = code => bronnen.has(code) ? clone(bronnen.get(code)) : { status: 403, error: 'Geen actieve aanbieder.' };
  const toegang = {
    ontvanger: code => code ? selecteer(code) : { org: 'rtg', supplierCode: null, naam: 'RTG Travel' },
    leverancier: selecteer
  };
  const bewerkCollectie = (vorm, werk) => {
    assert.deepEqual(vorm, { reisAanvragen: 'lijst' });
    const result = queue.then(async () => {
      const concept = clone(data), uit = await werk(concept);
      if (failPublish && failPublish(concept, uit)) { failPublish = null; throw new Error('gesimuleerde opslaguitval vóór publicatie'); }
      data = concept;
      return clone(uit);
    });
    queue = result.catch(() => {});
    return result;
  };
  const boekingen = new Map(), pogingen = [], bekendPogingen = [], modes = [];
  const pay = {
    vrijgavePoort: { intern: () => null }, // lokale, expliciet gesimuleerde huispoort
    rekLid: codenaam => 'lid:' + codenaam,
    rekPartner: code => 'partner:' + code,
    boekBekend: async vraag => {
      bekendPogingen.push(clone(vraag));
      const boeking = boekingen.get(vraag.economischeSleutel);
      if (!boeking) return { status: 404, onbekend: true, code: 'PAY_BOEKING_ONBEKEND' };
      if (!['van', 'naar', 'centen', 'soort', 'ref'].every(k => boeking[k] === vraag[k]))
        return { status: 503, error: 'Afwijkende economische identiteit.' };
      return { ok: true, boeking: clone(boeking), herhaald: true };
    },
    boekAsync: async vraag => {
      pogingen.push(clone(vraag));
      const mode = modes.shift();
      if (mode === 'throw-before') throw new Error('gesimuleerde uitval vóór betaling');
      let boeking = boekingen.get(vraag.economischeSleutel);
      if (!boeking) {
        boeking = { id: 'PAY-' + (boekingen.size + 1), at: tijd, ...clone(vraag) };
        boekingen.set(vraag.economischeSleutel, boeking);
      }
      if (mode === 'throw-after') throw new Error('gesimuleerde uitval na betaling');
      if (mode === 'error-after') return { status: 503, error: 'Gesimuleerd onbekend antwoord na commit.' };
      if (typeof mode === 'function') return mode(clone(boeking));
      return { ok: true, boeking: clone(boeking) };
    }
  };
  const dienst = maakReisketen({ bewerkCollectie, toegang, payVan: () => pay, commerceVan, nu: () => tijd });
  // De kernproef simuleert uitsluitend de bestaande identiteitspoort;
  // echte sessie/intrekkingscontroles staan in reisketen-financiele-grenzen.
  const betaal = dienst.betaal;
  dienst.betaal = (actor, codenaam, b) => betaal(actor, codenaam, b, () => ({ ok: true }));
  const h = { dienst, pay, boekingen, pogingen, bekendPogingen, modes, bronnen,
    snapshot: () => clone(data), nu: value => { tijd = value; },
    failPublish: predicate => { failPublish = predicate; },
    body: (reis, extra = {}) => ({ ref: reis.ref, versie: reis.versie, idem: 'handeling_' + (++teller), ...extra }),
    rij: ref => clone(data.reisAanvragen.find(a => a.ref === ref)) };
  return h;
}

function offerte(h, reis, extra = {}) {
  return h.body(reis, { valuta: 'EUR', geldigTot: '2026-11-20T10:00:00.000Z',
    voorwaarden: 'Aanvraag onder deze expliciete voorwaarden.',
    rollen: { hoedanigheid: 'reisagent', contractpartij: 'Eigen verkoper', factureert: 'Eigen verkoper',
      aansprakelijk: 'Aansprakelijkheid volgens de overeengekomen voorwaarden.' },
    onderdelen: [
      { id: 'slaap', wat: 'Twee overnachtingen', soort: 'verblijf', productRef: 'HOTEL-EIGEN-42', supplierCode: 'HOTEL', centen: 30000, verschuldigdCenten: 24000 },
      { id: 'rit', wat: 'Transfer naar accommodatie', soort: 'vervoer', productRef: 'TRANSFER-EIGEN-51', supplierCode: 'TRANSFER', centen: 5000, verschuldigdCenten: 4000 }
    ], ...extra });
}
function geslaagd(uit) { assert.equal(uit.ok, true, JSON.stringify(uit)); return uit.reis; }
test('briefing blijft bij eigen klant en verkoper, startreplay bindt wensen en bedrijfsoverzicht is zaakgebonden', async () => {
  const h = huis(), briefing = { reizigers: 2, dagen: 3, tempo: 'rustig', doelen: ['leren'],
    rollen: ['hotel', 'local'], budgetCenten: 30000, delenMetVerkoper: true };
  const b = { titel: 'Persoonlijke wens', bestemming: 'Eigen bestemming', supplierCode: bureau.supplierCode, idem: 'briefing-start', briefing };
  const voor = h.snapshot();
  assert.equal((await h.dienst.start(lid, 'reiziger-maan', { ...b, briefing: { ...briefing, delenMetVerkoper: false } })).status, 400);
  assert.deepEqual(h.snapshot(), voor);
  let r = geslaagd(await h.dienst.start(lid, 'reiziger-maan', b));
  assert.equal(r.briefing.budgetCenten, 30000);
  assert.equal((await h.dienst.start(lid, 'reiziger-maan', b)).herhaald, true);
  assert.equal((await h.dienst.start(lid, 'reiziger-maan', { ...b, briefing: { ...briefing, reizigers: 3 } })).status, 409);
  r = geslaagd(await h.dienst.biedAan(bureau, offerte(h, r, { programma: jubileum() })));
  assert.equal(r.wensvergelijking.budgetVerschilCenten, -5000);
  assert.deepEqual(r.wensvergelijking.ontbrekendeRollen, ['local']);
  const eigen = await h.dienst.zaken(bureau);
  assert.equal(eigen.bedrijfsoverzicht.reizen, 1);
  assert.equal(eigen.bedrijfsoverzicht.categorieen.aangeboden.offerteCenten, 35000);
  assert.equal((await h.dienst.zaken(kantoor)).bedrijfsoverzicht.reizen, 0);
  assert.equal((await h.dienst.zaken({ ...bureau, supplierCode: 'ANDERE-ZAAK' })).bedrijfsoverzicht.reizen, 0);
  assert.equal((await h.dienst.mijn(anderLid)).reizen.length, 0);
  r = geslaagd(await h.dienst.akkoord(lid, h.body(r, { offerteHash: r.offerte.hash })));
  const provider = (await h.dienst.opdrachten(hotel)).reizen[0];
  assert.equal(Object.hasOwn(provider, 'briefing'), false); assert.equal(Object.hasOwn(provider, 'wensvergelijking'), false);
});
function jubileum() {
  return { naam: 'Persoonlijk jubileum', kosten: { voorbereidingMinuten: 90, uurkostenCenten: 4000, overigeCenten: 500 },
    momenten: [
      { id: 'rit', rol: 'taxi', dag: 1, tijd: '12:00', duurMinuten: 30, bufferMinuten: 30 },
      { id: 'slaap', rol: 'hotel', dag: 1, tijd: '13:00', duurMinuten: 30, bufferMinuten: 0 }
    ] };
}
const afrekenvraag = (r, h) => ({ ref: r.ref, versie: h ? h.rij(r.ref).keten.versie : r.versie,
  offerteHash: (r.offerte || h.rij(r.ref).keten.offerte).hash });
test('afrekening sluit per onderdeel op de echte interne inning, zonder geld of status te veranderen', async () => {
  for (const actor of [kantoor, bureau]) {
    const h = huis(); let reis = await bevestigd(h, actor);
    let r = await h.dienst.afrekening(actor, afrekenvraag(reis, h));
    assert.equal(r.afrekening.betaling.status, 'niet-geclaimd');
    assert.equal(r.afrekening.betaling.ontvangenCenten, 0);
    reis = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis)));
    const voor = h.snapshot(), pogingen = h.pogingen.length;
    r = await h.dienst.afrekening(actor, afrekenvraag(reis));
    assert.equal(r.ok, true, JSON.stringify(r));
    const a = r.afrekening;
    assert.equal(a.betaling.status, 'bevestigd'); assert.equal(a.betaling.ontvangenCenten, 35000);
    assert.equal(a.leveranciersCenten, 28000); assert.equal(a.verkopersVerschilCenten, 7000);
    assert.equal(a.regels.reduce((s, p) => s + p.gedektDoorInningCenten, 0), 35000);
    assert.equal(a.verkoopCenten, a.leveranciersCenten + a.verkopersVerschilCenten);
    for (const key of ['pspKostenCenten', 'uitbetaaldCenten']) assert.equal(a[key], null, key + ' is niet nul');
    assert.equal(a.terugbetaaldCenten, 0);
    assert.equal(a.status, 'niet-afgewikkeld');
    assert.equal(JSON.stringify(a).includes('user-17'), false);
    assert.equal(JSON.stringify(a).includes('lid:reiziger'), false);
    assert.deepEqual(h.snapshot(), voor); assert.equal(h.pogingen.length, pogingen);
    assert.equal((await h.dienst.afrekening(hotel, afrekenvraag(reis))).status, 404);
    assert.equal((await h.dienst.afrekening(actor, { ...afrekenvraag(reis), versie: reis.versie - 1 })).status, 409);
    assert.equal((await h.dienst.afrekening(actor, { ...afrekenvraag(reis), offerteHash: 'vals' })).status, 409);
  }
});

test('afrekening onderscheidt niet geboekt, onbekend en geboekt met ontbrekend reisherstel', async () => {
  for (const mode of ['throw-before', 'throw-after']) {
    const h = huis(), reis = await bevestigd(h, bureau); h.modes.push(mode);
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis))).status, 503);
    const voor = h.snapshot();
    const r = await h.dienst.afrekening(bureau, afrekenvraag(reis, h));
    assert.equal(r.afrekening.betaling.status, mode === 'throw-before' ? 'niet-geboekt' : 'reisherstel-nodig');
    assert.equal(r.afrekening.regels[0].gedektDoorInningCenten, null);
    assert.deepEqual(h.snapshot(), voor); assert.equal(h.pogingen.length, 1);
    h.pay.boekBekend = async () => { throw new Error('testuitval'); };
    const onbekend = await h.dienst.afrekening(bureau, afrekenvraag(reis, h));
    assert.equal(onbekend.afrekening.betaling.status, 'onbekend');
    assert.equal(onbekend.afrekening.betaling.ontvangenCenten, null);
  }
});

test('afwijkend of verdwenen grootboekbewijs geeft geen betaalde afrekening', async () => {
  const h = huis(); let reis = await bevestigd(h);
  reis = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis)));
  const origineel = h.pay.boekBekend, bewijs = await origineel(h.pogingen[0]);
  for (const key of ['van', 'naar', 'centen', 'soort', 'ref', 'id']) {
    h.pay.boekBekend = async () => ({ ok: true, boeking: { ...bewijs.boeking, [key]: 'afwijkend' } });
    const r = await h.dienst.afrekening(kantoor, afrekenvraag(reis));
    assert.equal(r.afrekening.betaling.status, 'afwijking', key);
    assert.equal(r.afrekening.betaling.ontvangenCenten, null);
  }
  h.pay.boekBekend = async () => ({ status: 404, onbekend: true, code: 'PAY_BOEKING_ONBEKEND' });
  assert.equal((await h.dienst.afrekening(kantoor, afrekenvraag(reis))).afrekening.betaling.status, 'afwijking');
  h.pay.boekBekend = async () => ({ status: 404, onbekend: true });
  assert.equal((await h.dienst.afrekening(kantoor, afrekenvraag(reis))).afrekening.betaling.status, 'onbekend');
  assert.equal(h.pogingen.length, 1);
});

test('afrekening weigert een bronrace en een tijdens lezen ingetrokken tenant', async () => {
  for (const intrekken of [false, true]) {
    const h = huis(); let reis = await bevestigd(h, bureau);
    reis = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis)));
    const origineel = h.pay.boekBekend;
    h.pay.boekBekend = async v => {
      const bewijs = await origineel(v);
      if (intrekken) h.bronnen.delete('BUREAU');
      else geslaagd(await h.dienst.vraagNazorg(lid, h.body(reis, { offerteHash: reis.offerte.hash, soort: 'annulering',
        onderdelen: ['slaap'], toelichting: 'Verandering tijdens grootboeklezing' })));
      return bewijs;
    };
    assert.equal((await h.dienst.afrekening(bureau, afrekenvraag(reis))).status, intrekken ? 403 : 409);
    assert.equal(h.pogingen.length, 1);
  }
});
test('programma loopt door dezelfde keten: privé-economie, eigen opdrachten en begrensd hergebruik', async () => {
  const h = huis(); let reis = await aangevraagd(h, bureau);
  reis = geslaagd(await h.dienst.biedAan(bureau, offerte(h, reis, { programma: jubileum() })));
  assert.equal(reis.economie.geraamdeBijdrageCenten, 500);
  assert.equal(reis.herbruikbaarProgramma, null);
  const klant = (await h.dienst.mijn(lid, reis.ref)).reizen[0];
  assert.equal(klant.offerte.programma.momenten.length, 2);
  assert.equal(klant.offerte.programma.kosten, undefined);
  assert.equal(klant.economie, undefined);
  assert.equal((await h.dienst.evalueerProgramma(bureau, h.body(reis, { minuten: 60, les: 'behouden' }))).status, 409);
  reis = geslaagd(await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash })));
  const eigen = (await h.dienst.opdrachten(hotel)).reizen[0];
  assert.deepEqual(eigen.opdrachten.map(p => p.moment.rol), ['hotel']);
  assert.equal(JSON.stringify(eigen).includes('uurkosten'), false);
  for (const [actor, id] of [[hotel, 'slaap'], [transfer, 'rit']])
    reis = geslaagd(await h.dienst.opdracht(actor, h.body(reis, { onderdeel: id, besluit: 'accepteer', bewijsRef: 'TEST-ACCEPT' })));
  reis = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis)));
  for (const [actor, id] of [[hotel, 'slaap'], [transfer, 'rit']])
    reis = geslaagd(await h.dienst.opdracht(actor, h.body(reis, { onderdeel: id, besluit: 'lever', bewijsRef: 'TEST-DELIVER' })));
  const body = h.body(reis, { minuten: 60, les: 'meer-tijd' });
  assert.equal((await h.dienst.evalueerProgramma(kantoor, body)).status, 404);
  assert.equal((await h.dienst.evalueerProgramma(hotel, body)).status, 404);
  const voor = h.rij(reis.ref);
  assert.equal((await h.dienst.evalueerProgramma(bureau, { ...body, minuten: -1 })).status, 400);
  assert.deepEqual(h.rij(reis.ref), voor);
  reis = geslaagd(await h.dienst.evalueerProgramma(bureau, body));
  assert.equal(reis.economie.gemeldeVoorbereidingCenten, 4000);
  assert.equal(reis.programmaEvaluatie.offerteHash, reis.offerte.hash);
  assert.deepEqual(Object.keys(reis.herbruikbaarProgramma), ['momenten', 'les', 'hergebruikVan']);
  assert.equal(reis.herbruikbaarProgramma.les, 'meer-tijd');
  assert.equal((await h.dienst.evalueerProgramma(bureau, body)).herhaald, true);
  assert.equal((await h.dienst.evalueerProgramma(bureau, { ...body, les: 'behouden' })).status, 409);
  assert.equal((await h.dienst.evalueerProgramma(bureau, h.body(reis, { minuten: 60, les: 'behouden' }))).status, 409);
  assert.equal((await h.dienst.mijn(lid, reis.ref)).reizen[0].programmaEvaluatie, undefined);
  assert.equal((await h.dienst.afronden(bureau, h.body(reis))).status, 409, 'evaluatie heft settlementgrens niet op');
  const feedback = h.body(reis, { offerteHash: reis.offerte.hash, score: 4, les: 'meer-tijd', delenMetVerkoper: true });
  assert.equal((await h.dienst.reizigersfeedback(anderLid, feedback)).status, 404);
  assert.equal((await h.dienst.reizigersfeedback(lid, { ...feedback, delenMetVerkoper: false })).status, 400);
  assert.equal((await h.dienst.reizigersfeedback(lid, { ...feedback, offerteHash: 'vals' })).status, 400);
  reis = geslaagd(await h.dienst.reizigersfeedback(lid, feedback));
  assert.equal((await h.dienst.reizigersfeedback(lid, feedback)).herhaald, true);
  assert.equal((await h.dienst.reizigersfeedback(lid, { ...feedback, score: 5 })).status, 409);
  assert.equal((await h.dienst.zaken(bureau, reis.ref)).reizen[0].reizigersfeedback.score, 4);
  assert.equal((await h.dienst.opdrachten(hotel)).reizen[0].reizigersfeedback, undefined);
  const volgende = await aangevraagd(h, bureau), hergebruikVan = { ref: reis.ref, offerteHash: reis.offerte.hash };
  const plan = { ...jubileum(), hergebruikVan };
  const nieuw = geslaagd(await h.dienst.biedAan(bureau, offerte(h, volgende, { programma: plan })));
  assert.deepEqual(nieuw.offerte.programma.hergebruikVan, hergebruikVan);
  assert.equal((await h.dienst.mijn(lid, nieuw.ref)).reizen[0].offerte.programma.hergebruikVan, undefined);
  assert.equal((await h.dienst.zaken(bureau, nieuw.ref)).reizen[0].leerlus.vorigeMinuten, 60);
  const vreemde = await aangevraagd(h, kantoor);
  assert.equal((await h.dienst.biedAan(kantoor, offerte(h, vreemde, { programma: plan }))).status, 409);
  assert.equal((await h.dienst.biedAan(bureau, offerte(h, nieuw, { programma: { ...plan, hergebruikVan: { ...hergebruikVan, offerteHash: 'vals' } } }))).status, 409);
  let vervolg = geslaagd(await h.dienst.akkoord(lid, h.body(nieuw, { offerteHash: nieuw.offerte.hash })));
  for (const besluit of ['accepteer', 'lever']) {
    for (const [actor, id] of [[hotel, 'slaap'], [transfer, 'rit']])
      vervolg = geslaagd(await h.dienst.opdracht(actor, h.body(vervolg, { onderdeel: id, besluit, bewijsRef: 'TEST-VERVOLG' })));
    if (besluit === 'accepteer') vervolg = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(vervolg)));
  }
  geslaagd(await h.dienst.evalueerProgramma(bureau, h.body(vervolg, { minuten: 30, les: 'behouden' })));
  const lus = (await h.dienst.zaken(bureau, vervolg.ref)).reizen[0].leerlus;
  assert.equal(lus.verschilMinuten, 30);
  assert.match(lus.uitleg, /geen bewezen besparing/);
});

test('Commerce-bronselectie controleert prijswijziging, uitval, betaalherstel en eigen projecties', async () => {
  const bron = { id: 'dienst:HOTEL:spa', bron: 'dienstenplein', type: 'dienst', titel: 'Persoonlijk ontvangst',
    aanbieder: { soort: 'zaak', code: 'HOTEL' }, prijs: { bedrag: 25, eenheid: 'per persoon', valuta: 'EUR' },
    open: true, beschikbaar: { tekst: 'Op aanvraag' }, werkwoorden: ['vraag'], geheim: 'GEEN-KLANTDATA' };
  let stand = { ok: true, volledig: true, koopbaren: [bron] };
  const h = huis(() => ({ aanbod: () => stand }));
  const kies = (await h.dienst.zaken(kantoor)).aanbod.aanbiedingen[0];
  assert.equal(kies.geheim, undefined);
  let reis = await aangevraagd(h);
  const body = offerte(h, reis); body.onderdelen[0].productRef = kies.id;
  body.onderdelen[0].catalogus = { id: kies.id, hash: kies.hash, geheim: 'NIET-BEWAREN' };
  assert.equal((await h.dienst.biedAan(kantoor, { ...body, onderdelen: [{ ...body.onderdelen[0], supplierCode: 'TRANSFER' }] })).status, 409);
  reis = geslaagd(await h.dienst.biedAan(kantoor, body));
  assert.deepEqual(reis.offerte.onderdelen[0].catalogus, { id: kies.id, hash: kies.hash });
  assert.equal(reis.offerte.onderdelen[0].centen, 30000, 'geen catalogusprijs als reisprijs');
  assert.equal((await h.dienst.mijn(lid, reis.ref)).aanbod, undefined);
  bron.prijs.bedrag = 30;
  assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash }))).status, 409);
  bron.prijs.bedrag = 25;
  stand.volledig = false;
  assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash }))).status, 503);
  assert.deepEqual((await h.dienst.zaken(kantoor)).aanbod.aanbiedingen, []);
  stand.volledig = true;
  reis = geslaagd(await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash })));
  for (const [actor, id] of [[hotel, 'slaap'], [transfer, 'rit']])
    reis = geslaagd(await h.dienst.opdracht(actor, h.body(reis, { onderdeel: id, besluit: 'accepteer', bewijsRef: 'TEST' })));
  bron.prijs.bedrag = 30;
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis))).status, 409);
  assert.equal(h.pogingen.length, 0);
  bron.prijs.bedrag = 25;
  h.modes.push('throw-after'); const betaling = h.body(reis);
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', betaling)).status, 503);
  stand = null;
  assert.equal(geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', betaling)).betaling.status, 'betaald');
  assert.equal(h.pogingen.length, 1, 'bestaand betaalbewijs herstelt zonder nieuwe bron of inning');
});

test('feedback vóór levering en hergebruik zonder evaluatie schrijven niets', async () => {
  const h = huis(), reis = await aangevraagd(h), voor = h.rij(reis.ref);
  assert.equal((await h.dienst.reizigersfeedback(lid, h.body(reis, { score: 5, les: 'behouden', delenMetVerkoper: true }))).status, 409);
  const plan = jubileum(); plan.hergebruikVan = { ref: reis.ref, offerteHash: 'zelf' };
  assert.equal((await h.dienst.biedAan(kantoor, offerte(h, reis, { programma: plan }))).status, 409);
  assert.deepEqual(h.rij(reis.ref), voor);
});

test('programmaplanning is gehasht, ongeldige planning schrijft niets', async () => {
  const h = huis(), reis = await aangevraagd(h, bureau), voor = h.rij(reis.ref);
  const plan = jubileum(); plan.momenten[1].tijd = '12:45';
  assert.equal((await h.dienst.biedAan(bureau, offerte(h, reis, { programma: plan }))).status, 400);
  assert.deepEqual(h.rij(reis.ref), voor);
  const eerste = geslaagd(await h.dienst.biedAan(bureau, offerte(h, reis, { programma: jubileum() })));
  plan.momenten[1].tijd = '14:00';
  const tweede = geslaagd(await h.dienst.biedAan(bureau, offerte(h, eerste, { programma: plan })));
  assert.notEqual(eerste.offerte.hash, tweede.offerte.hash);
  assert.equal((await h.dienst.akkoord(lid, h.body(tweede, { offerteHash: eerste.offerte.hash }))).status, 409);
});
async function aangevraagd(h, actor = kantoor) {
  return geslaagd(await h.dienst.start(lid, 'reiziger-maan', { titel: 'Eigen vakantie', bestemming: 'Eigen bestemming',
    supplierCode: actor.supplierCode, idem: h.body({}).idem }));
}
async function aangeboden(h, actor = kantoor) {
  const reis = await aangevraagd(h, actor);
  return geslaagd(await h.dienst.biedAan(actor, offerte(h, reis)));
}
async function geaccepteerd(h, actor = kantoor) {
  const reis = await aangeboden(h, actor);
  return geslaagd(await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash })));
}
async function bevestigd(h, actor = kantoor) {
  let reis = await geaccepteerd(h, actor);
  reis = geslaagd(await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'accepteer', bewijsRef: 'HOTEL-ACCEPTATIE-1' })));
  return geslaagd(await h.dienst.opdracht(transfer, h.body(reis, { onderdeel: 'rit', besluit: 'accepteer', bewijsRef: 'TRANSFER-ACCEPTATIE-1' })));
}

test('dezelfde spiegelreis werkt voor RTG en zelfstandig bureau zonder schijn-afwikkeling', async () => {
  const h = huis(), refs = [];
  for (const actor of [kantoor, bureau]) {
    let reis = await bevestigd(h, actor); refs.push(reis.ref);
    assert.equal(reis.status, 'bevestigd');
    reis = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis)));
    assert.equal(reis.betaling.status, 'betaald');
    assert.equal(reis.betaling.centen, 35000);
    reis = geslaagd(await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'lever', bewijsRef: 'HOTEL-LEVERING-1' })));
    assert.equal(reis.status, 'bevestigd', 'één levering is niet de hele reis');
    reis = geslaagd(await h.dienst.opdracht(transfer, h.body(reis, { onderdeel: 'rit', besluit: 'lever', bewijsRef: 'TRANSFER-LEVERING-1' })));
    assert.equal(reis.status, 'geleverd');
    const voor = h.rij(reis.ref);
    const sluit = await h.dienst.afronden(actor, h.body(reis));
    assert.equal(sluit.status, 409);
    assert.match(sluit.error, /settlement/);
    assert.deepEqual(h.rij(reis.ref), voor, 'geen afgewezen afsluitmutatie of bewijs');
    const beeld = (await h.dienst.zaken(actor, reis.ref)).reizen[0];
    assert.deepEqual(beeld.aansluiting, { ontvangenCenten: 35000, verschuldigdCenten: 28000,
      settlement: 'niet-gekwalificeerd', externeBetaalprovider: 'niet-gekoppeld', kostenbesparing: 'niet-gemeten' });
    assert.equal(beeld.kwalificatie, 'ondersteund');
    assert.equal(beeld.operationeelBewezen, false);
    assert.equal(beeld.directBoekbaarBewezen, false);
  }
  assert.notEqual(refs[0], refs[1]);
  assert.deepEqual([...h.boekingen.values()].map(b => b.naar), ['rtg:reisbureau', 'partner:BUREAU']);
  assert.equal((await h.dienst.zaken(kantoor)).reizen.length, 1);
  assert.equal((await h.dienst.zaken(bureau)).reizen.length, 1);
  assert.deepEqual(h.snapshot().reisAanvragen.find(a => a.ref === 'LEGACY'),
    { ref: 'LEGACY', customerKey: lid.actorRef, codename: 'oude-reiziger' });
});

test('verkoper-, klant- en leveranciersgrenzen zijn niet te wijzigen via de body', async () => {
  const h = huis(), reis = await aangeboden(h, bureau), voor = h.rij(reis.ref);
  assert.deepEqual((await h.dienst.zaken(kantoor, reis.ref)).reizen, []);
  assert.deepEqual((await h.dienst.zaken({ ...bureau, org: 'ANDERE-ORG' }, reis.ref)).reizen, []);
  assert.deepEqual((await h.dienst.mijn(anderLid, reis.ref)).reizen, []);
  assert.equal((await h.dienst.biedAan(kantoor, offerte(h, reis, { org: bureau.org, supplierCode: bureau.supplierCode }))).status, 404);
  assert.equal((await h.dienst.akkoord(anderLid, h.body(reis, { offerteHash: reis.offerte.hash, customerKey: lid.actorRef }))).status, 404);
  assert.equal((await h.dienst.afronden(kantoor, h.body(reis, { org: bureau.org }))).status, 404);
  assert.equal((await h.dienst.betaal(anderLid, 'reiziger-maan', h.body(reis, { customerKey: lid.actorRef }))).status, 404);
  assert.deepEqual(h.rij(reis.ref), voor);
  assert.equal(h.pogingen.length, 0);
});

test('een leverancier ziet uitsluitend de eigen opdracht en niet klantkey, marge of andere leverancier', async () => {
  const h = huis(), reis = await geaccepteerd(h, bureau);
  const beeld = (await h.dienst.opdrachten(hotel)).reizen[0];
  assert.deepEqual(Object.keys(beeld).sort(), ['opdrachten', 'ref', 'status', 'verkoper', 'versie']);
  assert.deepEqual(beeld.opdrachten.map(p => p.id), ['slaap']);
  assert.equal(beeld.opdrachten[0].verschuldigdCenten, 24000);
  const json = JSON.stringify(beeld);
  for (const verboden of ['user-17', 'reiziger-maan', 'customerKey', 'codenaam', 'totaalCenten', 'TRANSFER', 'TRANSFER-EIGEN-51', '35000', '30000'])
    assert.equal(json.includes(verboden), false, verboden);
  assert.deepEqual((await h.dienst.opdrachten({ ...hotel, org: 'ANDERE-ORG' })).reizen, []);
  assert.equal((await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'rit', besluit: 'accepteer',
    bewijsRef: 'VERVALST', org: transfer.org, supplierCode: transfer.supplierCode }))).status, 404);
  beeld.opdrachten[0].status = 'geleverd';
  assert.equal(h.rij(reis.ref).keten.leveringen[0].status, 'aangevraagd', 'projecties delen geen opslagreferenties');
  const klant = (await h.dienst.mijn(lid, reis.ref)).reizen[0];
  assert.equal(JSON.stringify(klant).includes('verschuldigdCenten'), false);
  assert.equal(JSON.stringify(klant).includes('user-17'), false);
  klant.offerte.rollen.contractpartij = 'VERVALST';
  assert.equal(h.rij(reis.ref).keten.offerte.rollen.contractpartij, 'Eigen verkoper');
});

test('productbron bewaart de gecontroleerde leverancierbinding van offerte tot eigen opdracht', async () => {
  const h = huis(), vraag = await aangevraagd(h, bureau), b = offerte(h, vraag);
  const vervalst = { soort: 'live-boeking', org: 'VERVALSTE-ORG', supplierCode: 'ANDERE-ZAAK', productRef: 'VERVALST' };
  b.onderdelen = b.onderdelen.map(p => ({ ...p, productRef: ' ' + p.productRef + ' ',
    org: vervalst.org, bron: vervalst, economischeHerkomst: 'rtg', economischeEigenaar: 'rtg' }));
  let reis = geslaagd(await h.dienst.biedAan(bureau, b));
  const bronnen = [hotel, transfer].map((actor, i) => ({ soort: 'opgegeven-productreferentie',
    org: actor.org, supplierCode: actor.supplierCode, productRef: b.onderdelen[i].productRef.trim() }));
  assert.deepEqual(reis.offerte.onderdelen.map(p => p.bron), bronnen);
  for (const p of reis.offerte.onderdelen) {
    assert.equal(Object.hasOwn(p, 'economischeHerkomst'), false, 'een productreferentie bewijst geen economische klasse');
    assert.equal(Object.hasOwn(p, 'economischeEigenaar'), false);
  }
  const { hash: afdruk, ...grond } = reis.offerte;
  assert.equal(hash(grond), afdruk, 'de bronbinding valt onder de geaccepteerde offertehash');
  const gewijzigdeGrond = clone(grond);
  gewijzigdeGrond.onderdelen[0].bron.org = vervalst.org;
  assert.notEqual(hash(gewijzigdeGrond), afdruk);
  reis = geslaagd(await h.dienst.akkoord(lid, h.body(reis, { offerteHash: afdruk, bron: vervalst })));
  const keten = h.rij(reis.ref).keten;
  assert.deepEqual(keten.offerte.onderdelen.map(p => p.bron), bronnen);
  assert.deepEqual(keten.leveringen.map(p => p.bron), bronnen);
  for (const [i, actor] of [hotel, transfer].entries()) {
    const beeld = (await h.dienst.opdrachten(actor)).reizen[0];
    assert.equal(beeld.opdrachten.length, 1);
    assert.deepEqual(beeld.opdrachten[0].bron, bronnen[i]);
    assert.equal(beeld.opdrachten[0].productRef, bronnen[i].productRef);
    assert.equal(JSON.stringify(beeld).includes(bronnen[1 - i].supplierCode), false, 'geen bron van de andere aanbieder');
    beeld.opdrachten[0].bron.org = vervalst.org;
    assert.deepEqual(h.rij(reis.ref).keten.leveringen[i].bron, bronnen[i], 'projectie wijzigt de vastgelegde bron niet');
  }
});

test('vervalste opdrachtbron geeft een andere leverancier geen recht en overschrijft ook bij de eigen leverancier niets', async () => {
  const h = huis(); let reis = await geaccepteerd(h, bureau);
  const voor = h.rij(reis.ref), bron = voor.keten.leveringen[0].bron;
  assert.ok(bron, 'de opdracht heeft een concrete productbron');
  const vervalst = { soort: 'live-boeking', org: transfer.org, supplierCode: transfer.supplierCode, productRef: 'VERVALST' };
  const poging = actor => h.dienst.opdracht(actor, h.body(reis, { onderdeel: 'slaap', besluit: 'accepteer',
    bewijsRef: 'EIGEN-VERKLARING', org: hotel.org, supplierCode: hotel.supplierCode, productRef: vervalst.productRef, bron: vervalst }));
  assert.equal((await poging(transfer)).status, 404);
  assert.deepEqual(h.rij(reis.ref), voor);
  assert.deepEqual((await h.dienst.opdrachten({ ...hotel, org: transfer.org })).reizen, []);
  assert.deepEqual((await h.dienst.opdrachten({ ...hotel, supplierCode: transfer.supplierCode })).reizen, []);
  reis = geslaagd(await poging(hotel));
  assert.deepEqual(reis.opdrachten[0].bron, bron);
  assert.equal(reis.opdrachten[0].productRef, bron.productRef);
  assert.deepEqual(h.rij(reis.ref).keten.leveringen[0].bron, bron);
});

test('dubbele start is transactioneel één aanvraag; gewijzigde gegevens met dezelfde sleutel conflicteren', async () => {
  const h = huis(), vraag = { titel: 'Vakantie', bestemming: 'Bestemming', idem: 'start_uniek', org: bureau.org };
  const uitslagen = await Promise.all([h.dienst.start(lid, 'reiziger-maan', vraag), h.dienst.start(lid, 'reiziger-maan', clone(vraag))]);
  assert.equal(geslaagd(uitslagen[0]).ref, geslaagd(uitslagen[1]).ref);
  assert.equal(uitslagen[1].herhaald, true);
  assert.equal(h.snapshot().reisAanvragen.filter(a => a.keten).length, 1);
  assert.equal(h.rij(uitslagen[0].reis.ref).keten.verkoper.org, 'rtg', 'body-org is geen ontvanger');
  assert.equal((await h.dienst.start(lid, 'reiziger-maan', { ...vraag, bestemming: 'Anders' })).status, 409);
  assert.equal((await h.dienst.start(lid, 'reiziger-maan', { ...vraag, supplierCode: 'BUREAU' })).status, 409);
});

test('twee apparaten: exacte versie voorkomt lost update, idem replay schrijft geen tweede gebeurtenis', async () => {
  const h = huis(), reis = await aangevraagd(h), eerste = offerte(h, reis), tweede = offerte(h, reis, { voorwaarden: 'Andere voorwaarden.' });
  const uit = await Promise.all([h.dienst.biedAan(kantoor, eerste), h.dienst.biedAan(kantoor, tweede)]);
  const actueel = geslaagd(uit[0]);
  assert.equal(uit[1].status, 409);
  const voor = h.rij(reis.ref);
  const opnieuw = await h.dienst.biedAan(kantoor, clone(eerste));
  assert.equal(opnieuw.herhaald, true);
  assert.equal(opnieuw.reis.versie, actueel.versie);
  assert.deepEqual(h.rij(reis.ref), voor);
  assert.equal((await h.dienst.biedAan(kantoor, { ...eerste, voorwaarden: 'Manipulatie.' })).status, 409);
  assert.equal((await h.dienst.biedAan(kantoor, { ...eerste, idem: 'nieuwe_idem', versie: 0 })).status, 409);
  assert.deepEqual(h.rij(reis.ref), voor);
});

test('offerte is gehasht, versiegebonden en niet na verval of met oude hash te aanvaarden', async () => {
  const h = huis(); let reis = await aangeboden(h);
  const raw = h.rij(reis.ref).keten.offerte, { hash: digest, ...inhoud } = raw;
  assert.equal(digest, hash(inhoud));
  assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: 'onjuist' }))).status, 409);
  const oudeHash = reis.offerte.hash;
  reis = geslaagd(await h.dienst.biedAan(kantoor, offerte(h, reis, { voorwaarden: 'Gewijzigde voorwaarden.' })));
  assert.equal(reis.offerte.versie, 2);
  assert.notEqual(reis.offerte.hash, oudeHash);
  assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: oudeHash }))).status, 409);
  h.nu(reis.offerte.geldigTot);
  const voor = h.rij(reis.ref);
  assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash }))).status, 409);
  assert.deepEqual(h.rij(reis.ref), voor);
});

test('gesloten of hergebonden leverancier maakt een bestaande offerte niet alsnog uitvoerbaar', async () => {
  for (const verander of [h => h.bronnen.delete('HOTEL'), h => h.bronnen.set('HOTEL', { org: 'NIEUWE-ORG', supplierCode: 'HOTEL', naam: 'Andere eigenaar' })]) {
    const h = huis(), reis = await aangeboden(h); verander(h);
    assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash }))).status, 409);
    assert.equal(h.rij(reis.ref).keten.akkoord, null);
    assert.deepEqual(h.rij(reis.ref).keten.leveringen, []);
  }
});

test('ongeldige geld-, rol-, termijn- en aanbiedercontracten veranderen niets', async () => {
  const h = huis(), reis = await aangevraagd(h), basis = offerte(h, reis), voor = h.rij(reis.ref);
  const varianten = [
    { valuta: 'USD' }, { voorwaarden: '' }, { geldigTot: '2026-11-11T10:00:00Z' }, { geldigTot: '2030-01-01' },
    { rollen: { ...basis.rollen, hoedanigheid: 'platformbeheerder' } }, { onderdelen: [] },
    { onderdelen: [basis.onderdelen[0], basis.onderdelen[0]] },
    ...[0, -1, 1.5, 10000001, Infinity].map(centen => ({ onderdelen: [{ ...basis.onderdelen[0], centen }] })),
    { onderdelen: [{ ...basis.onderdelen[0], verschuldigdCenten: 30001 }] },
    { onderdelen: [{ ...basis.onderdelen[0], supplierCode: 'ONBEKEND' }] }
  ];
  for (const extra of varianten) {
    const uit = await h.dienst.biedAan(kantoor, { ...basis, ...extra });
    assert.ok([400, 403].includes(uit.status), JSON.stringify(extra));
    assert.deepEqual(h.rij(reis.ref), voor);
  }
  const goed = geslaagd(await h.dienst.biedAan(kantoor, { ...basis,
    onderdelen: basis.onderdelen.map(p => ({ ...p, org: 'VERVALSTE-ORG', naam: 'VERVALST' })) }));
  assert.equal(goed.offerte.onderdelen[0].org, hotel.org);
  assert.equal(goed.offerte.onderdelen[0].naam, 'Zelfstandige accommodatie');
});

test('een gesloten of hergebonden verkoper krijgt geen nieuw akkoord of leveranciersopdrachten', async () => {
  for (const verander of [h => h.bronnen.delete('BUREAU'), h => h.bronnen.set('BUREAU',
    { org: 'ANDERE-EIGENAAR', supplierCode: 'BUREAU', naam: 'Ander bureau' })]) {
    const h = huis(), reis = await aangeboden(h, bureau), voor = h.rij(reis.ref);
    verander(h);
    assert.equal((await h.dienst.akkoord(lid, h.body(reis, { offerteHash: reis.offerte.hash }))).status, 409);
    assert.deepEqual(h.rij(reis.ref), voor);
  }
});

test('meerregelige offertevoorwaarden werken; HTML en andere besturingstekens blijven geweigerd', async () => {
  const h = huis(), reis = await aangevraagd(h), b = offerte(h, reis);
  b.voorwaarden = 'Dag 1: aankomst.\nDag 2: excursie.';
  b.rollen.aansprakelijk = 'Leverancier voor eigen uitvoering.\r\nVerkoper voor coördinatie.';
  for (const fout of ['Regel\u0000nul', '<script>tekst</script>', 'Regel\tverborgen']) {
    assert.equal((await h.dienst.biedAan(kantoor, { ...b, voorwaarden: fout })).status, 400);
  }
  const uit = geslaagd(await h.dienst.biedAan(kantoor, b));
  assert.equal(uit.offerte.voorwaarden, b.voorwaarden);
  assert.equal(uit.offerte.rollen.aansprakelijk, b.rollen.aansprakelijk);
  const { hash: afdruk, ...grond } = uit.offerte;
  assert.equal(hash(grond), afdruk);
});

test('leveringsbewijs bewaart de eerdere acceptatie met actor en tijd; replay voegt niets toe', async () => {
  const h = huis(); let reis = await bevestigd(h, bureau);
  const acceptatie = h.rij(reis.ref).keten.leveringen[0].bewijzen[0];
  assert.equal(acceptatie.besluit, 'accepteer');
  assert.equal(acceptatie.bewijsRef, 'HOTEL-ACCEPTATIE-1');
  assert.equal(acceptatie.actorRef, hotel.actorRef);
  reis = geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis)));
  h.nu('2026-11-12T12:00:00.000Z');
  const b = h.body(reis, { onderdeel: 'slaap', besluit: 'lever', bewijsRef: 'HOTEL-LEVERING-2' });
  geslaagd(await h.dienst.opdracht(hotel, b));
  const bewijzen = h.rij(reis.ref).keten.leveringen[0].bewijzen;
  assert.equal(bewijzen.length, 2);
  assert.deepEqual(bewijzen[0], acceptatie);
  assert.equal(bewijzen[1].besluit, 'lever');
  assert.equal(bewijzen[1].at, '2026-11-12T12:00:00.000Z');
  assert.equal((await h.dienst.opdracht(hotel, b)).herhaald, true);
  assert.deepEqual(h.rij(reis.ref).keten.leveringen[0].bewijzen, bewijzen);
});

test('leveranciersweigering stopt inning en vervolg; geen schijnbevestiging of automatische compensatie', async () => {
  const h = huis(); let reis = await geaccepteerd(h);
  reis = geslaagd(await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'weiger', bewijsRef: 'HOTEL-WEIGERING-1' })));
  assert.equal(reis.status, 'herstel-vereist');
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis))).status, 409);
  assert.equal((await h.dienst.opdracht(transfer, h.body(reis, { onderdeel: 'rit', besluit: 'accepteer', bewijsRef: 'TRANSFER-ACCEPTATIE' }))).status, 409);
  assert.equal((await h.dienst.afronden(kantoor, h.body(reis))).status, 409);
  assert.equal(h.pogingen.length, 0);
  assert.equal(h.rij(reis.ref).keten.leveringen[0].status, 'geweigerd');
  assert.equal(h.rij(reis.ref).keten.leveringen[1].status, 'aangevraagd');
});

test('aanvraag, gedeeltelijke acceptatie en ongeïnde bevestiging zijn geen bewijs van levering', async () => {
  const h = huis(); let reis = await geaccepteerd(h);
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis))).status, 409);
  assert.equal((await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'lever', bewijsRef: 'VOORBARIG' }))).status, 409);
  reis = geslaagd(await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'accepteer', bewijsRef: 'HOTEL-OK' })));
  assert.equal(reis.status, 'gedeeltelijk-bevestigd');
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis))).status, 409);
  reis = geslaagd(await h.dienst.opdracht(transfer, h.body(reis, { onderdeel: 'rit', besluit: 'accepteer', bewijsRef: 'TRANSFER-OK' })));
  assert.equal((await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'lever', bewijsRef: 'NOG-ONBETAALD' }))).status, 409);
  assert.equal(h.pogingen.length, 0);
});

test('ontbrekende Pay of verouderde eerste betaalversie maakt geen claim of boeking', async () => {
  const h = huis(), reis = await bevestigd(h), voor = h.rij(reis.ref);
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis, { versie: reis.versie - 1 }))).status, 409);
  delete h.pay.boekAsync;
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', h.body(reis))).status, 503);
  assert.deepEqual(h.rij(reis.ref), voor);
  assert.equal(h.boekingen.size, 0);
});

test('concurrente betaling en replay delen één economische boeking en één bevestiging', async () => {
  const h = huis(), reis = await bevestigd(h, bureau), b = h.body(reis);
  const uit = await Promise.all([h.dienst.betaal(lid, 'reiziger-maan', b), h.dienst.betaal(lid, 'reiziger-maan', clone(b))]);
  for (const r of uit) assert.equal(geslaagd(r).betaling.status, 'betaald');
  assert.equal(h.boekingen.size, 1);
  assert.equal(new Set(h.pogingen.map(p => p.economischeSleutel)).size, 1);
  assert.equal(h.rij(reis.ref).keten.gebeurtenissen.filter(e => e.soort === 'betaling-bevestigd').length, 1);
  const voor = h.rij(reis.ref), pogingen = h.pogingen.length;
  assert.equal(geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', b)).betaling.status, 'betaald');
  assert.deepEqual(h.rij(reis.ref), voor);
  assert.equal(h.pogingen.length, pogingen);
});

for (const mode of ['throw-before', 'throw-after', 'error-after']) {
  test('onbekende betaaluitkomst herstelt zonder dubbele inning: ' + mode, async () => {
    const h = huis(), reis = await bevestigd(h), b = h.body(reis);
    h.modes.push(mode);
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
    assert.equal(h.boekingen.size, mode === 'throw-before' ? 0 : 1);
    assert.equal((await h.dienst.opdracht(hotel, h.body(reis, { onderdeel: 'slaap', besluit: 'lever', bewijsRef: 'TE-VROEG' }))).status, 409);
    assert.equal(geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', b)).betaling.status, 'betaald');
    assert.equal(h.boekingen.size, 1);
    assert.equal(h.rij(reis.ref).keten.gebeurtenissen.filter(e => e.soort === 'betaling-bevestigd').length, 1);
    assert.equal(new Set(h.pogingen.map(p => p.economischeSleutel)).size, 1);
  });
}

test('crash na Pay-commit vóór reispublicatie blijft herstelbaar via dezelfde economische identiteit', async () => {
  const h = huis(), reis = await bevestigd(h), b = h.body(reis);
  h.failPublish(concept => concept.reisAanvragen.some(a => a.keten && a.keten.betaling && a.keten.betaling.status === 'betaald'));
  await assert.rejects(h.dienst.betaal(lid, 'reiziger-maan', b), /opslaguitval/);
  assert.equal(h.boekingen.size, 1);
  assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
  assert.equal(h.rij(reis.ref).keten.gebeurtenissen.some(e => e.soort === 'betaling-bevestigd'), false);
  assert.equal(geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', b)).betaling.status, 'betaald');
  assert.equal(h.boekingen.size, 1);
  assert.equal(h.pogingen.length, 1, 'herstel leest alleen het bestaande betaalbewijs');
  assert.equal(h.pogingen[0].economischeSleutel, h.bekendPogingen[0].economischeSleutel);
});

test('veranderde betaler kan een reeds geclaimde inning niet overnemen', async () => {
  const h = huis(), reis = await bevestigd(h), b = h.body(reis);
  h.modes.push('throw-before');
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
  assert.equal((await h.dienst.betaal(lid, 'andere-codenaam', b)).status, 409);
  assert.equal(h.pogingen.length, 1);
  assert.equal(h.boekingen.size, 0);
});

test('al geboekte inning herstelt read-only na sluiting, herbinding of codenaamwijziging', async () => {
  for (const wijzig of [h => h.bronnen.delete('HOTEL'), h => h.bronnen.delete('BUREAU'),
    h => h.bronnen.set('HOTEL', { org: 'NIEUWE-ORG', supplierCode: 'HOTEL', naam: 'Nieuwe eigenaar' }),
    h => h.bronnen.set('BUREAU', { org: 'NIEUWE-ORG', supplierCode: 'BUREAU', naam: 'Nieuwe verkoper' })]) {
    const h = huis(), reis = await bevestigd(h, bureau), b = h.body(reis);
    h.modes.push('throw-after');
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    wijzig(h);
    const uit = geslaagd(await h.dienst.betaal(lid, 'nieuwe-codenaam', b));
    assert.equal(uit.betaling.status, 'betaald');
    assert.equal(h.pogingen.length, 1, 'gesloten zaken krijgen geen nieuwe geldactie');
    assert.equal(h.boekingen.size, 1);
    assert.equal(h.bekendPogingen[0].van, 'lid:reiziger-maan', 'het oorspronkelijke betaalbewijs wordt opgezocht');
    assert.equal(h.rij(reis.ref).keten.gebeurtenissen.filter(g => g.soort === 'betaling-bevestigd').length, 1);
  }
});

test('onbekende niet-geboekte claim blijft dicht na verkoper- of leveranciersluiting', async () => {
  for (const code of ['HOTEL', 'BUREAU']) {
    const h = huis(), reis = await bevestigd(h, bureau), b = h.body(reis);
    h.modes.push('throw-before');
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    h.bronnen.delete(code);
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 409);
    assert.equal(h.bekendPogingen.length, 1);
    assert.equal(h.pogingen.length, 1);
    assert.equal(h.boekingen.size, 0);
    assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
  }
});

test('een onbereikbare of afwijkende read-only betaalcontrole autoriseert nooit opnieuw innen', async () => {
  for (const antwoord of [null, { status: 404, onbekend: true }, { status: 409, error: 'andere beweging' },
    { status: 503, onbekend: true, code: 'PAY_BOEKING_ONBEKEND' }, { ok: true, boeking: { id: 'VERKEERD' } }]) {
    const h = huis(), reis = await bevestigd(h), b = h.body(reis);
    h.modes.push('throw-before');
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    h.pay.boekBekend = async () => antwoord;
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    assert.equal(h.pogingen.length, 1);
    assert.equal(h.boekingen.size, 0);
    assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
  }
});

test('een afwijkend betaalbewijs bevestigt niets en bewaart de herstelclaim', async () => {
  for (const afwijking of [b => ({ ...b, van: 'lid:ander' }), b => ({ ...b, naar: 'partner:ANDER' }),
    b => ({ ...b, centen: b.centen - 1 }), b => ({ ...b, ref: 'ANDERE-REIS' }),
    ...[null, '', 1, {}, [], true].map(id => b => ({ ...b, id }))]) {
    const h = huis(), reis = await bevestigd(h), b = h.body(reis);
    h.modes.push(boeking => ({ ok: true, boeking: afwijking(boeking) }));
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
    assert.equal(h.rij(reis.ref).keten.gebeurtenissen.some(e => e.soort === 'betaling-bevestigd'), false);
    assert.equal(geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', b)).betaling.status, 'betaald');
    assert.equal(h.boekingen.size, 1);
  }
});

test('ketenbetaling accepteert uitsluitend expliciet succes, niet een truthy succesvlag', async () => {
  for (const ok of [undefined, false, 1, 'true', {}, []]) {
    const h = huis(), reis = await bevestigd(h), b = h.body(reis);
    h.modes.push(boeking => ({ ok, boeking }));
    assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
    assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
    assert.equal(h.rij(reis.ref).keten.gebeurtenissen.some(e => e.soort === 'betaling-bevestigd'), false);
    assert.equal(h.boekingen.size, 1);
    assert.equal(geslaagd(await h.dienst.betaal(lid, 'reiziger-maan', b)).betaling.status, 'betaald');
    assert.equal(h.pogingen.length, 1);
    assert.equal(h.rij(reis.ref).keten.gebeurtenissen.filter(e => e.soort === 'betaling-bevestigd').length, 1);
  }
});

test('de boekingssoort is onderdeel van betaalbewijs, niet alleen bedrag en rekeningen', async () => {
  const h = huis(), reis = await bevestigd(h), b = h.body(reis);
  h.modes.push(boeking => ({ ok: true, boeking: { ...boeking, soort: 'verkeerde-handeling' } }));
  assert.equal((await h.dienst.betaal(lid, 'reiziger-maan', b)).status, 503);
  assert.equal(h.rij(reis.ref).keten.betaling.status, 'bezig');
});

test('teruggedraaide opslagmutatie publiceert geen offerte of auditregel', async () => {
  const h = huis(), reis = await aangevraagd(h), b = offerte(h, reis), voor = h.rij(reis.ref);
  h.failPublish(concept => concept.reisAanvragen.some(a => a.keten && a.keten.offerte));
  await assert.rejects(h.dienst.biedAan(kantoor, b), /opslaguitval/);
  assert.deepEqual(h.rij(reis.ref), voor);
  assert.equal(geslaagd(await h.dienst.biedAan(kantoor, b)).versie, reis.versie + 1);
  assert.equal(h.rij(reis.ref).keten.ontvangsten.length, 1);
});
