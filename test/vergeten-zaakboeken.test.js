/* WAT EEN ZAAK VAN EEN LID IN HAAR BOEKEN HEEFT, EN WAT DAARVAN BLIJFT (AVG art. 17;
   server/kern/vergeten/zaakboeken.js). Elk domein wist zijn eigen collectie; hier staat
   per domein wat er weggaat, wat er blijft, en drie dingen die voor allemaal gelden:

   - een ander met een naam die er alleen op lijkt, verliest niets;
   - een collectie die nog niet bestaat, ontstaat niet door te wissen;
   - ontbreekt de vergeetfunctie van een domein, dan gaat er niets stil voorbij.

   Dat de verwijderroute dit ook doet bewaken test/vergeten-zaken-route.test.js en de bezem
   van test/vergeten.test.js. Draai: node --test test/vergeten-zaakboeken.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');

const S = path.join(__dirname, '..', 'server');
const heelnaam = require('../server/lib/heelnaam');
const { WEG, OP_VERZOEK } = heelnaam;
const WILMA = 'user-7', BRAM = 'user-70';
const W = 'Gouden Panter 4350', B = 'Gouden Panter 4351', W_VERLENGD = 'Gouden Panter 43501';
const kopie = (x) => JSON.parse(JSON.stringify(x));
/* Wissen terwijl er niets staat: het antwoord is nul en de opslag blijft leeg. */
const schept = (db, wis) => { const voor = JSON.stringify(db.data); wis(); assert.equal(JSON.stringify(db.data), voor, 'wissen legt niets aan'); };

test('1. een codenaam is een hele naam: de staart hoort erbij', () => {
  const n = heelnaam(W), demo = heelnaam('Amberen Vos');
  for (const t of [W, 'Dag ' + W + ', tot dan', W + ': 2027-03-05 19:15', '"' + W + '"']) assert.equal(n.noemt(t), true, t);
  for (const t of [B, W_VERLENGD, 'Gouden Panter', 'x' + W, '', null, undefined, 7]) assert.equal(n.noemt(t), false, String(t));
  assert.equal(demo.noemt('Dag Amberen Vos, ja'), true);
  for (const t of ['Amberen Vos 1A2B kocht', 'Amberen Vos · 1A2B', 'Amberen Vossen']) assert.equal(demo.noemt(t), false, 'de vaste demonaam zit in de naam van een ander: ' + t);
  assert.equal(demo.zonder('Amberen Vos 1A2B en Amberen Vos.', WEG), 'Amberen Vos 1A2B en (verwijderd).');
  assert.equal(n.zonder(W + ', ' + W, '$&'), '$&, $&', 'wat ervoor in de plaats komt is letterlijk');
  for (const leeg of ['', null, undefined, '  ']) { assert.equal(heelnaam(leeg).noemt('wat dan ook'), false); assert.equal(heelnaam(leeg).zonder('tekst', WEG), 'tekst'); }
});

/* ---------- de Mall ---------- */
const plek = require(path.join(S, 'kern', 'mall', 'plek'))({});
const ZAAK = { code: 'ZAAK', name: 'Proefzaak', type: 'beauty', city: 'Ibiza', mall: {} };
const ANDER = { code: 'ANDER', name: 'Andere zaak', type: 'beauty', city: 'Ibiza', mall: {} };
function mall() {
  const db = { data: {} };
  /* De Mall schrijft door de collectiepoort en vraagt daar opnieuw of het nog mag (kern/mall/aanvraagpoort.js). */
  const bewerkCollectie = (vorm, werk) => {
    const w = { mallAanvragen: db.data.mallAanvragen || [], vakOffertes: db.data.vakOffertes || [], suppliers: [ZAAK, ANDER] };
    const uit = werk(w); db.data.mallAanvragen = w.mallAanvragen; return uit;
  };
  const mag = { actueel: () => true };
  const api = require(path.join(S, 'kern', 'mall', 'aanvragen'))({ db, crypto, plek, bewerkCollectie, save() {} }).mallAanvragen;
  const plaats = async (key, naam, wat) => (await api.plaats(key, naam, { wat, plek: 'Ibiza', verdieping: 'beauty', wanneer: '2027-03-04', budget: 80, sleutel: wat }, mag)).aanvraag;
  const reageer = async (a, zaak = ZAAK) => (await api.reageer(zaak, a.id, { versie: a.versie, tekst: 'Dat kan: ' + a.wat, prijs: 90 }, undefined, mag)).aanvraag;
  const kies = async (key, a) => (await api.kies(key, a.id, 'ZAAK', { versie: a.versie }, undefined, mag)).aanvraag;
  const doe = async (a, actie, tekst) => (await api.zaakActie(ZAAK, a.id, actie, { versie: a.versie, tekst }, undefined, mag)).aanvraag;
  return { db, api, mag, plaats, reageer, kies, doe };
}

test('2. de Mall: een eigen vraag gaat weg, ook als er al een zaak gekozen was', async () => {
  const m = mall();
  const open = await m.plaats(WILMA, W, 'Een knipbeurt voor mijn hond');
  const beantwoord = await m.reageer(await m.plaats(WILMA, W, 'Iets tegen eczeem'));
  const gegund = await m.kies(WILMA, await m.reageer(await m.plaats(WILMA, W, 'Een massage voor twee')));
  const gestopt = await m.doe(await m.kies(WILMA, await m.reageer(await m.plaats(WILMA, W, 'Een behandeling thuis'))), 'aanvaard');
  assert.equal((await m.api.sluit(WILMA, gestopt.id, { versie: gestopt.versie }, undefined, m.mag)).error, undefined);
  const vanBram = await m.kies(BRAM, await m.reageer(await m.plaats(BRAM, B, 'Een afspraak op maandag')));
  const bewaard = kopie(m.db.data.mallAanvragen.find((a) => a.id === vanBram.id));

  assert.equal(m.api.vergeet(WILMA), 4);
  assert.deepEqual(kopie(m.db.data.mallAanvragen), [bewaard], 'alleen de vraag van Bram staat er nog, onaangeroerd (user-7 is niet user-70)');
  for (const a of [open, beantwoord, gegund, gestopt])
    assert.equal((await m.api.reageer(ZAAK, a.id, { versie: a.versie, tekst: 'Dat kan.', prijs: 1 }, undefined, m.mag)).status, 404);
  assert.equal(m.api.vergeet(WILMA), 0, 'een tweede keer vindt niets meer');
  for (const niets of [null, undefined, '']) assert.equal(m.api.vergeet(niets), 0);
  assert.equal(m.db.data.mallAanvragen.length, 1);
});

test('3. de Mall: een klus die een zaak aannam of afrondde blijft, zonder persoon, zonder woorden en dicht', async () => {
  const m = mall();
  const inBehandeling = await m.doe(await m.kies(WILMA, await m.reageer(await m.plaats(WILMA, W, 'Een litteken laten bijwerken'))), 'aanvaard');
  const klaar = await m.doe(await m.doe(await m.kies(WILMA, await m.reageer(await m.reageer(await m.plaats(WILMA, W, 'Een pruik na mijn kuur')), ANDER)), 'aanvaard'), 'afronden', 'Afgesproken met ' + W);
  // afgerond en daarna door het lid heropend: de zaak heeft die klus nog steeds gedaan
  const weer = await m.doe(await m.doe(await m.kies(WILMA, await m.reageer(await m.plaats(WILMA, W, 'Een kleur voor mijn trouwdag'))), 'aanvaard'), 'afronden', 'Tot dan');
  assert.equal((await m.api.lidActie(WILMA, weer.id, 'heropen', { versie: weer.versie }, undefined, m.mag)).error, undefined);

  assert.equal(m.api.vergeet(WILMA), 3);
  assert.equal(m.db.data.mallAanvragen.length, 3);
  assert.equal(/litteken|kuur|trouwdag|Afgesproken|Tot dan|Gouden|Ibiza|user-7/.test(JSON.stringify(m.db.data)), false, JSON.stringify(m.db.data));
  for (const a of [inBehandeling, klaar, weer]) {
    const rij = m.db.data.mallAanvragen.find((x) => x.id === a.id);
    assert.deepEqual([rij.key, rij.codename, rij.wat, rij.inhoud, rij.sleutel, rij.laatste, rij.budget, rij.resultaat, rij.status],
      [null, WEG, OP_VERZOEK, '', '', null, null, null, 'gesloten']);
    assert.ok(rij.versie > a.versie, 'een scherm dat nog openstaat heeft een oude versie');
    assert.ok(rij.verloop.length && rij.verloop.every((v) => v.tekst === null && v.at && v.actie), 'de stappen blijven, zonder woorden');
    assert.deepEqual(rij.reacties.map((r) => [r.prijs, r.tekst]), rij.reacties.map(() => [90, OP_VERZOEK]));
    assert.equal(rij.wanneer, '2027-03-04', 'de dag van de klus blijft');
  }
  const lijst = m.api.voorZaak(ZAAK).aanvragen;
  assert.equal(lijst.length, 3, 'de zaak houdt haar klussen');
  for (const a of lijst) {
    assert.equal(a.van, WEG, 'een zaak is niet ineens de eigenaar, ook niet als de sleutel leeg is');
    assert.deepEqual([a.acties, a.resultaat, a.eigenaar !== undefined], [[], null, true]);
    for (const actie of ['reageer', 'aanvaard', 'afronden', 'teruggeven'])
      assert.equal((await m.api.zaakActie(ZAAK, a.id, actie, { versie: a.versie, tekst: 'Toch nog even' }, undefined, m.mag)).status, 409, actie);
  }
  assert.deepEqual(m.api.voorZaak(ANDER).aanvragen.map((a) => a.id), [klaar.id], 'wie er alleen op reageerde ziet zijn eigen bedrag nog');
  assert.deepEqual(m.api.mijn(WILMA).aanvragen, []);
  const leeg = mall(); schept(leeg.db, () => leeg.api.vergeet(WILMA));
});

/* ---------- beoordelingen ---------- */
test('4. een beoordeling: naam, sleutel en woorden eruit, het cijfer telt mee, en zij staat op geen lijst', () => {
  const beoordelingen = require(path.join(S, 'kern', 'ervaring', 'beoordelingen'));
  const rij = (id, key, codename, extra) => ({ id, supplierCode: 'KIKUNOI', supplierName: 'Sal de Mar', soort: 'order', ref: 'RTG-' + id, ...(key ? { key } : {}), codename, score: 2,
    tekst: 'Woorden van ' + id, at: '2026-12-01T10:00:00.000Z', ...extra });
  const db = { data: { reviewStats: { KIKUNOI: { som: 10, aantal: 5 } }, reviews: [
    rij('a', WILMA, W, { reactie: { tekst: 'Dat spijt ons, ' + W + '.', at: '2026-12-02T10:00:00.000Z' } }),
    rij('b', BRAM, B, { reactie: { tekst: 'Dank, ' + B + '.', at: '2026-12-02T10:00:00.000Z' } }),
    rij('oud', null, W), rij('lijkt', null, W_VERLENGD),
    rij('c', 'user-9', 'Stille Havik 47C9', { reactie: { tekst: 'Net als bij ' + W + ' gaat dit anders.', at: '2026-12-02T10:00:00.000Z' } })
  ] } };
  const voor = kopie(db.data);
  assert.equal(beoordelingen.vanZaak(db, 'KIKUNOI').length, 5);

  assert.equal(beoordelingen.vergeet(db, WILMA, W), 2, 'op sleutel, en op codenaam waar een oude rij geen sleutel heeft');
  const rijen = Object.fromEntries(db.data.reviews.map((r) => [r.id, r]));
  for (const id of ['a', 'oud']) {
    assert.deepEqual([rijen[id].key, rijen[id].codename, rijen[id].tekst, rijen[id].ref, rijen[id].score, rijen[id].supplierCode], [null, null, '', null, 2, 'KIKUNOI'], id);
  }
  assert.equal(rijen.a.reactie.tekst, 'Dat spijt ons, (verwijderd).', 'het antwoord is van de zaak en blijft, zonder de naam');
  assert.deepEqual([rijen.b, rijen.lijkt], [voor.reviews[1], voor.reviews[3]], 'een ander blijft onaangeroerd');
  assert.equal(rijen.c.reactie.tekst, 'Net als bij (verwijderd) gaat dit anders.', 'ook in een antwoord aan een ander gaat de naam eruit');
  assert.equal(rijen.c.tekst, voor.reviews[4].tekst);
  assert.deepEqual(db.data.reviewStats, voor.reviewStats, 'het gemiddelde blijft wat het was');
  assert.deepEqual(beoordelingen.vanZaak(db, 'KIKUNOI').map((r) => r.id), ['b', 'lijkt', 'c']);
  assert.equal(beoordelingen.vergeet(db, WILMA, W), 0);
  rijen.a.reactie.tekst = 'Net als bij ' + B + '.';
  beoordelingen.vergeet(db, 'user-99', B);
  assert.equal(rijen.a.reactie.tekst, 'Net als bij (verwijderd).', 'een gewiste rij kan nog de naam van een ander dragen');
  assert.equal(beoordelingen.vergeet(db, null, null), 0, 'zonder sleutel en zonder naam raakt hij niets, ook geen gewiste rij');
  const leeg = { data: {} }; schept(leeg, () => { beoordelingen.vergeet(leeg, WILMA, W); assert.deepEqual(beoordelingen.vanZaak(leeg, 'KIKUNOI'), []); });
});

/* ---------- de vakzaak ---------- */
test('5. offertes: de naam en alle vrije tekst eruit, de bedragen en de stand blijven, en wat openstond is ingetrokken', () => {
  const { offertes } = require(path.join(S, 'kern', 'vakwerk', 'vergeten'));
  const eigen = (db) => require(path.join(S, 'kern', 'eigencollectie'))({ db, domein: 'proef', bezit: { vakOffertes: 'lijst' } });
  const rij = (id, key, codename, extra) => ({ id, supplierCode: 'AYAKA', supplierName: 'Ayaka', customerKey: key, customerTier: 'rtg', customerCodename: codename,
    omschrijving: 'De badkamer aanpassen voor ' + id, wens: '2027-04-01', status: 'aangevraagd', at: '2026-12-01T10:00:00.000Z', ...extra });
  const regels = (id) => [{ omschrijving: 'Drempel weg voor ' + id, aantal: 2, stuk: 300, btw: 21, incl: 600, bron: 'los', dienstId: null },
    { omschrijving: 'Montage bij ' + id, aantal: 1, stuk: 300, btw: 21, incl: 300, bron: 'dienst', dienstId: 'd1' }];
  const prijs = { prijs: 900, subtotaal: 743.8, btwBedrag: 156.2, toelichting: 'Zoals besproken met ' + W, antwoordAt: '2026-12-02T10:00:00.000Z' };
  const boekingen = [
    { ref: 'B1', supplierCode: 'AYAKA', customerKey: WILMA, service: { id: 'offerte-OF-1', name: 'Offerte: De badkamer aanpassen voor OF-1', soort: 'dienst' }, price: 900 },
    { ref: 'B2', supplierCode: 'AYAKA', customerKey: BRAM, service: { id: 'offerte-OF-3', name: 'Offerte: De badkamer aanpassen voor OF-3', soort: 'dienst' }, price: 900 }];
  const db = { data: { vakOffertes: [
    rij('OF-1', WILMA, W, { status: 'akkoord', boekingRef: 'B1', regels: regels('OF-1'), ...prijs }),
    rij('OF-2', WILMA, W), rij('OF-4', WILMA, W, { status: 'aangeboden', regels: null, ...prijs }), rij('OF-5', WILMA, W, { status: 'afgewezen' }),
    rij('OF-3', BRAM, B, { status: 'akkoord', boekingRef: 'B2', regels: regels('OF-3'), ...prijs }), rij('OF-6', BRAM, B)] } };
  const voor = kopie(db.data.vakOffertes);
  const wis = offertes({ eigen: eigen(db), boekingenVanZaak: (code) => boekingen.filter((b) => b.supplierCode === code) });

  assert.equal(wis(WILMA, W), 4);
  const per = Object.fromEntries(db.data.vakOffertes.map((o) => [o.id, o]));
  for (const id of ['OF-1', 'OF-2', 'OF-4', 'OF-5'])
    assert.deepEqual([per[id].customerKey, per[id].customerTier, per[id].customerCodename, per[id].omschrijving, per[id].wens, per[id].toelichting], [null, null, null, OP_VERZOEK, null, null], id);
  assert.deepEqual(['OF-1', 'OF-2', 'OF-4', 'OF-5'].map((id) => per[id].status), ['akkoord', 'ingetrokken', 'ingetrokken', 'afgewezen'], 'wat openstond is ingetrokken, een besluit blijft een besluit');
  assert.deepEqual(['OF-1', 'OF-2', 'OF-4', 'OF-5'].map((id) => per[id].gewist), [undefined, true, true, undefined], 'alleen wat door de wissing dichtging draagt dat kenmerk; de verkoopcijfers slaan het over');
  assert.deepEqual([per['OF-1'].prijs, per['OF-1'].subtotaal, per['OF-1'].btwBedrag, per['OF-1'].boekingRef], [900, 743.8, 156.2, 'B1']);
  assert.deepEqual(per['OF-1'].regels, regels('OF-1').map((r) => ({ ...r, omschrijving: OP_VERZOEK })), 'aantallen, stuksprijzen, btw en de dienst blijven');
  assert.deepEqual(boekingen.map((b) => b.service), [{ id: 'offerte-OF-1', name: 'Offerte', soort: 'dienst' }, { id: 'offerte-OF-3', name: 'Offerte: De badkamer aanpassen voor OF-3', soort: 'dienst' }]);
  assert.deepEqual([per['OF-3'], per['OF-6']], [voor[4], voor[5]], 'die van Bram zijn niet geraakt');
  assert.equal(wis(WILMA, W), 0);
  assert.equal(wis(null, null), 0, 'zonder sleutel en naam raakt hij niets, ook geen rij waar beide al uit zijn');
  const leeg = { data: {} }; schept(leeg, () => offertes({ eigen: eigen(leeg), boekingenVanZaak: () => [] })(WILMA, W));
});

test('6. een beoordeling bij een vakzaak telt mee in het gemiddelde en staat niet meer in de lijst', () => {
  const db = { data: { vakReviews: [
    { supplierCode: 'AYAKA', ref: 'B1', codenaam: W, dienst: 'Offerte: De badkamer aanpassen voor mijn rolstoel', sterren: 2, tekst: 'Mijn zuurstof stond in de weg', at: '2026-12-03T10:00:00.000Z' },
    { supplierCode: 'AYAKA', ref: 'B2', codenaam: B, dienst: 'Knippen', sterren: 5, tekst: 'Mooi', at: '2026-12-03T11:00:00.000Z' },
    { supplierCode: 'AYAKA', ref: 'B3', codenaam: W, dienst: 'Knippen', sterren: 4, tekst: null, at: '2026-12-03T12:00:00.000Z' }] } };
  const pro4 = (d) => require(path.join(S, 'kern', 'vakwerk', 'pro4'))({ db: d, save() {}, findSupplier: () => null, isVak: () => false, scho: (t) => t, notifySupplier() {}, boekingenVanZaak: () => [] });
  const vak = pro4(db), score = vak.scoreVan('AYAKA');
  assert.equal(vak.reviewsVergeet(W), 2);
  assert.deepEqual(vak.scoreVan('AYAKA'), score, 'het cijfer en het aantal blijven');
  assert.deepEqual(vak.reviewsVanZaak('AYAKA').recent, [{ klant: B, dienst: 'Knippen', sterren: 5, tekst: 'Mooi', datum: '2026-12-03' }]);
  assert.deepEqual(db.data.vakReviews.map((r) => [r.codenaam, r.tekst, r.ref, r.dienst]), [[null, null, null, 'Offerte'], [B, 'Mooi', 'B2', 'Knippen'], [null, null, null, 'Knippen']]);
  assert.equal(vak.reviewsVergeet(null), 0, 'zonder naam raakt hij niets, ook geen gewiste rij');
  const leeg = { data: {} }; schept(leeg, () => pro4(leeg).reviewsVergeet(W));
});

/* ---------- het klantenboek ---------- */
test('7. de notitie van een zaak over hem gaat weg, die over een ander blijft', () => {
  const db = { data: { vakKlantNotities: {
    AYAKA: { [W]: 'Moeder is ziek', [B]: 'Komt vaak samen met ' + W + ', belt met ' + W_VERLENGD, [W_VERLENGD]: 'Vaste klant' },
    KIKUNOI: { [W]: 'Eet geen vis' }, LEEG: {} } } };
  const boek = (d) => require(path.join(S, 'kern', 'klantenboek'))({ db: d, save() {}, scho: (t) => t, boekingenVanZaak: () => [], ordersVanZaak: () => [] });
  assert.equal(boek(db).vergeet(W), 2);
  assert.deepEqual(db.data.vakKlantNotities, { AYAKA: { [B]: 'Komt vaak samen met (verwijderd), belt met ' + W_VERLENGD, [W_VERLENGD]: 'Vaste klant' }, LEEG: {} });
  assert.equal(boek(db).vergeet(W), 0);
  assert.equal(boek(db).vergeet(null), 0);
  const leeg = { data: {} }; schept(leeg, () => boek(leeg).vergeet(W));
});

/* ---------- de concepten van RTMAIL ---------- */
test('8. RTMAIL: een concept voor hem gaat weg, wat hij zelf klaarzette en instelde ook, en de post zelf blijft liggen', () => {
  const adres = require(path.join(S, 'kern', 'rtmail-adres'));
  const lade = (db) => require(path.join(S, 'kern', 'rtmail-schrijf'))({ db, save() {}, crypto, rtmail: { normAdres: (a) => adres.ontleed(a).adres } });
  const zaakBus = adres.adresVoor('zaak', 'KIKUNOI'), bus = adres.adresVoor('rtg', W), bramBus = adres.adresVoor('business', B);
  const oud = bus.split('@')[0].replace(/-/g, '') + '@rtmail';
  const db = { data: { rtmail: [{ id: 'm1', van: bus, naar: zaakBus, tekst: 'Mijn vraag' }] } }, l = lade(db);
  const zet = (van, naar, tekst, extra) => { const r = l.bewaar(van, { naar, onderwerp: 'Voor ' + tekst, tekst, ...extra }); assert.equal(r.ok, true, r.error); return r.concept.id; };
  zet(zaakBus, bus, 'De nieuwe schrijfwijze'); zet(zaakBus, oud, 'De oude schrijfwijze');
  zet(zaakBus, adres.adresVoor('lifestyle', W), 'Gepland', { plan: '2099-01-01T10:00:00.000Z' });
  zet(bus, bramBus, 'Van hemzelf'); zet(bus, '', 'Nog zonder ontvanger');
  const blijft = zet(zaakBus, bramBus, 'Aan Bram'), noemt = zet(zaakBus, bramBus, 'Net als bij ' + W + ' en ' + W_VERLENGD);
  const lijkt = zet(zaakBus, adres.adresVoor('rtg', W_VERLENGD), 'Aan wie er op lijkt'), buiten = zet(zaakBus, bus.split('@')[0] + '@elders.example', 'Aan een adres buiten het huis');
  const vanBram = zet(bramBus, bus, 'Dag ' + W + ', kom je zaterdag?');
  l.zetHandtekening(bus, 'Groet van het koor'); l.zetHandtekening(bramBus, 'Bram');
  const sleutel = (a) => a.split('@')[0].replace(/-/g, '');
  db.data.rtmailSchrijf.vakken[sleutel(zaakBus)] = { handtekening: 'Sal de Mar', afwezig: { tekst: 'Wij zijn dicht' }, aliassen: [], beantwoord: { [sleutel(bus)]: 'x', [sleutel(bramBus)]: 'y' } };
  const post = JSON.stringify(db.data.rtmail);

  assert.equal(l.vergeet(W), 5, 'drie van de zaak, twee van hemzelf');
  const rest = Object.fromEntries(db.data.rtmailSchrijf.concepten.map((c) => [c.id, c]));
  assert.deepEqual(Object.keys(rest).sort(), [blijft, noemt, lijkt, buiten, vanBram].sort());
  assert.deepEqual([rest[blijft].naar, rest[blijft].tekst], [bramBus, 'Aan Bram']);
  assert.equal(rest[noemt].tekst, 'Net als bij (verwijderd) en ' + W_VERLENGD);
  assert.deepEqual([rest[vanBram].naar, rest[vanBram].tekst], ['', 'Dag (verwijderd), kom je zaterdag?'], 'wat een ander lid schreef blijft, zonder het adres en zonder de naam');
  assert.equal(l.instellingen(bus).handtekening, '', 'zijn eigen instellingen zijn weg; een afwezigheidsbericht zou anders in zijn naam blijven antwoorden');
  assert.equal(l.instellingen(bramBus).handtekening, 'Bram');
  assert.deepEqual(db.data.rtmailSchrijf.vakken[sleutel(zaakBus)].beantwoord, { [sleutel(bramBus)]: 'y' });
  assert.equal(JSON.stringify(db.data.rtmail), post, 'de verstuurde post gaat langs kern/rtmail-vergeten.js (proef 8b)');
  assert.equal(l.vergeet(W), 0); assert.equal(l.vergeet(''), 0);
  const leeg = { data: {} }; schept(leeg, () => lade(leeg).vergeet(W));
});

/* ---------- de bel van de zaak ---------- */
test('9. de bel: een melding over hem wordt een neutrale regel, wie haar mag lezen blijft gelijk, en een naamgenoot houdt de zijne', () => {
  const { vergeet, NEUTRAAL } = require(path.join(S, 'kern', 'leverancier', 'meldingvergeten'));
  const { meldingenVoor } = require(path.join(S, 'kern', 'leverancier', 'personeelzicht'));
  const n = (id, title, body, extra) => ({ id, read: false, at: '2026-12-01T19:15:42.000Z', icon: 'agenda', title, body, ...extra });
  const db = { data: { supplierNotifications: { KIKUNOI: [
    n('a', 'Nieuwe reservering', W + ': 2027-03-05 19:15, 2p · graag bij het raam'),
    n('b', W + ' → Team', 'Is er plek voor een kinderwagen?', { read: true }),
    { id: 'c', read: false, at: '2026-12-01T09:00:00.000Z', kind: 'markt', text: 'Nieuw bericht van ' + W + ' over de fiets' },
    n('d', 'Sollicitatie via RTG', 'Wilma Wegduiker (RTG-lid) solliciteert als kok, met cv.', { beperkt: 'werving', alleenVoor: { staffId: null } }),
    n('e', 'Sollicitatie via RTG', 'Wilma Wegduiker (RTG-lid) solliciteert als kok, met cv.'),
    n('f', 'NOODOPROEP Wilma Wegduiker', 'Directe assistentie nodig.'),
    n('g', 'Nieuwe reservering', B + ': 2027-03-05 19:15, 2p'),
    n('h', 'Nieuwe reservering', W_VERLENGD + ': 2027-03-05 19:15, 2p'),
    n('i', 'Ziekmelding', 'Marta heeft zich ziek gemeld.', { beperkt: 'afwezig', alleenVoor: { staffId: 2 } }),
    n('j', 'Bericht van Wilma Wegduiker', 'Ik kan vrijdag langskomen.', { beperkt: 'werving', alleenVoor: { staffId: null } }),
    n('k', 'Bericht van Wilma Wegduiker-Bos', 'Ik kan maandag langskomen.', { beperkt: 'werving', alleenVoor: { staffId: null } }),
    n('l', 'Sollicitatie via RTG', 'Wilma Wegduiker de Boer (RTG-lid) solliciteert als kok, met cv.', { beperkt: 'werving', alleenVoor: { staffId: null } })
  ], AYAKA: null } } };
  const voor = kopie(db.data.supplierNotifications.KIKUNOI);

  assert.equal(vergeet(db, { codenaam: W, namen: ['Wilma Wegduiker'] }), 6);
  const na = db.data.supplierNotifications.KIKUNOI, per = Object.fromEntries(na.map((x) => [x.id, x]));
  assert.deepEqual(na.map((x) => x.id), voor.map((x) => x.id), 'elke melding houdt haar regel en haar plek');
  for (const id of ['a', 'b', 'd', 'e', 'j']) assert.deepEqual([per[id].icon, per[id].title, per[id].body], [NEUTRAAL.icon, NEUTRAAL.title, NEUTRAAL.body], id);
  assert.deepEqual([per.c.kind, per.c.title], ['markt', undefined]); assert.equal(/Gouden|fiets/.test(per.c.text), false);
  assert.deepEqual([per.a.read, per.b.read], [false, true]);
  assert.equal(per.a.at, '2026-12-01T00:00:00.000Z', 'het moment wees nog naar de reservering die ernaast ligt');
  for (const id of ['f', 'g', 'h', 'i', 'k', 'l']) assert.deepEqual(per[id], voor.find((x) => x.id === id), id + ' gaat niet over hem');
  /* Een sollicitatie zien alleen managers. De oude vorm draagt die beperking alleen in haar
     titel, en de titel verdwijnt. */
  assert.deepEqual(meldingenVoor(na, { staffId: 9, role: 'staff' }).map((x) => x.id), meldingenVoor(voor, { staffId: 9, role: 'staff' }).map((x) => x.id));
  assert.equal(per.e.beperkt, 'werving');
  assert.equal(vergeet(db, { codenaam: W, namen: ['Wilma Wegduiker'] }), 0);
  assert.equal(vergeet(db, { codenaam: null, namen: ['', null, undefined] }), 0, 'zonder naam raakt hij niets');
  const leeg = { data: {} }; schept(leeg, () => vergeet(leeg, { codenaam: W }));
});

/* ---------- de volgers ---------- */
test('10. zijn sleutel gaat uit de volgerslijst van elke zaak, en een nieuwe post legt niets meer voor hem klaar', () => {
  const { vergeet } = require(path.join(S, 'kern', 'leverancier', 'volgers'));
  const db = { data: { suppliers: [{ code: 'A', name: 'A', salon: { volgers: [WILMA, BRAM], bio: 'x' } }, { code: 'B', name: 'B', salon: {} }, { code: 'C', name: 'C' }, { code: 'D', name: 'D', salon: { volgers: [WILMA] } }] } };
  assert.equal(vergeet(db, WILMA), 2);
  assert.deepEqual(db.data.suppliers.map((s) => s.salon), [{ volgers: [BRAM], bio: 'x' }, {}, undefined, { volgers: [] }], 'user-7 is niet user-70, en waar geen lijst was komt er geen');
  assert.equal(vergeet(db, WILMA), 0); assert.equal(vergeet(db, null), 0);
  const leeg = { data: {} }; schept(leeg, () => vergeet(leeg, WILMA));
});

/* ---------- de verstuurde post ---------- */
function postkantoor() {
  const db = { data: {} }, save = () => {};
  const rtmail = require(path.join(S, 'kern', 'rtmail'))({ db, save, crypto, integriteitSleutel: Buffer.alloc(32, 7) });
  return { db, rtmail, wis: () => require(path.join(S, 'kern', 'rtmail-vergeten'))({ db, save, rtmail })(W) };
}
const A = require(path.join(S, 'kern', 'rtmail-adres'));
const HEM = A.adresVoor('rtg', W), OUD_HEM = A.lokaalVan(W).replace(/-/g, '') + '@rtmail', BRAMS = A.adresVoor('business', B), ZAAKS = A.adresVoor('zaak', 'KIKUNOI');

test('8b. verstuurde post: wat hij schreef verdwijnt overal, de ander houdt zijn eigen tekst', () => {
  const { db, rtmail, wis } = postkantoor();
  const stuur = (van, naar, tekst, extra) => { const m = rtmail.stuur({ van, naar, onderwerp: 'O', tekst, bron: 'lid', ...extra }); assert.ok(m.id, m.error); return m.id; };
  const vraag = stuur(HEM, ZAAKS, 'Mijn vraag'); stuur(OUD_HEM, BRAMS, 'Dag Bram'); stuur(HEM, OUD_HEM, 'Aan mezelf');
  const antwoord = stuur(ZAAKS, HEM, 'Dag ' + W + ', dat kan. Mail ' + HEM, { antwoordOp: vraag });
  const vanBram = stuur(BRAMS, OUD_HEM, 'Kom je, ' + W + '?');
  const over = stuur(ZAAKS, BRAMS, 'Net als bij ' + W + ' en ' + W_VERLENGD), los = stuur(BRAMS, ZAAKS, 'Groet aan ' + W);
  const rtg = rtmail.stuur({ naar: HEM, onderwerp: 'Welkom', tekst: 'Van RTG', bron: 'systeem' }); assert.equal(rtg.van, 'rtg@rtmail');
  assert.equal(rtmail.mailing({ van: ZAAKS, onderwerp: 'Winter', tekst: 'De kaart', soort: 'nieuwsbrief', bron: 'zaak' }, [HEM, BRAMS]).bezorgd, 2);
  const stuk = stuur(ZAAKS, HEM, 'Stuk'); db.data.rtmail.berichten.find((m) => m.id === stuk).tekst = 'Vervalst';
  db.data.rtmailTeams = { teams: [{ id: 't', adres: ZAAKS, dossiers: { [vraag]: { notities: [{ tekst: 'Over ' + W }] }, [los]: { status: 'nieuw' } }, toegewezen: { [vraag]: 'user-9' } }] };
  db.data.rtmailBewaar = { vakken: { [A.busVan(HEM)]: { dagen: 30 } }, vernietigingen: [{ postvak: A.busVan(HEM), door: A.busVan(HEM), aantal: 2 }] };

  const uit = wis(), rest = Object.fromEntries(db.data.rtmail.berichten.map((m) => [m.id, m]));
  assert.deepEqual([uit.weg, uit.geschoond, uit.wacht], [5, 4, 0], 'drie van hemzelf, een van RTG en zijn nieuwsbrief');
  assert.deepEqual([rest[antwoord].naar, rest[antwoord].tekst], ['(verwijderd)', 'Dag (verwijderd), dat kan. Mail (verwijderd)']);
  assert.deepEqual([rest[vanBram].naar, rest[vanBram].tekst], ['(verwijderd)', 'Kom je, ' + W + '?'], 'wat een ander lid schreef blijft zoals het is');
  assert.equal(rest[over].tekst, 'Net als bij (verwijderd) en ' + W_VERLENGD);
  assert.equal(rest[los].tekst, 'Groet aan ' + W);
  assert.deepEqual([antwoord, vanBram, over, los, stuk].map((id) => rtmail.controleerIntegriteit(rest[id])), ['ongeschonden', 'ongeschonden', 'ongeschonden', 'ongeschonden', 'gewijzigd'],
    'een gaaf bericht blijft leesbaar, een vervalst bericht wordt niet alsnog echt');
  assert.deepEqual(rtmail.verzonden(BRAMS).map((m) => m.id).sort(), [vanBram, los].sort(), 'Bram houdt wat hij schreef');
  assert.equal(rtmail.verzonden(ZAAKS).find((m) => m.massa).massa.aantal, null, 'en de zaak haar mailing');
  assert.deepEqual(db.data.rtmailTeams.teams[0], { id: 't', adres: ZAAKS, dossiers: { [los]: { status: 'nieuw' } }, toegewezen: {} });
  assert.deepEqual(db.data.rtmailBewaar, { vakken: {}, vernietigingen: [{ postvak: '(verwijderd)', door: '(verwijderd)', aantal: 2 }] });
  assert.equal(JSON.stringify(db.data).includes(A.busVan(HEM)) || JSON.stringify(db.data).includes(A.lokaalVan(W) + '@'), false);
  assert.match(rtmail.stuur({ van: BRAMS, naar: rest[vanBram].naar, tekst: 'Nog een keer', bron: 'lid' }).error, /laten wissen/);
  assert.deepEqual(wis(), { weg: 0, geschoond: 0, wacht: 0 });
  const leeg = postkantoor(); schept(leeg.db, () => leeg.wis());
});

test('8c. post onder een juridische bewaring blijft liggen tot die eraf is, de rest gaat meteen', () => {
  const { db, rtmail, wis } = postkantoor();
  const stuur = (van, naar) => rtmail.stuur({ van, naar, onderwerp: 'O', tekst: 'Van ' + W, bron: 'lid' }).id;
  const bewaard = stuur(HEM, ZAAKS), terug = stuur(ZAAKS, HEM); stuur(HEM, BRAMS);
  db.data.rtmailBewaar = { vakken: { [A.busVan(ZAAKS)]: { bewaring: { zaak: 'Z1' } } }, vernietigingen: [] };
  const voor = JSON.stringify(db.data.rtmail.berichten.filter((m) => m.id !== db.data.rtmail.berichten[0].id));
  assert.deepEqual(wis(), { weg: 1, geschoond: 0, wacht: 2 });
  assert.equal(JSON.stringify(db.data.rtmail.berichten), voor, 'bewijs blijft precies zoals het was');
  db.data.rtmailBewaar.vakken[A.busVan(ZAAKS)].bewaring = null;
  assert.deepEqual(wis(), { weg: 1, geschoond: 1, wacht: 0 });
  assert.deepEqual(db.data.rtmail.berichten.map((m) => m.id), [terug]); assert.ok(bewaard);
  db.data.rtmail = { berichten: [], leiding: [{ id: 'l1', van: 'rtg@rtmail', naar: ZAAKS, onderwerp: 'Sollicitatie van ' + W, tekst: '' }] };
  db.data.rtmailBewaar.leiding = { holds: [{ stand: 'beoordeeld', ids: ['l1'] }] };
  assert.equal(wis().wacht, 1); assert.match(db.data.rtmail.leiding[0].onderwerp, new RegExp(W));
  db.data.rtmailBewaar.leiding.holds[0].stand = 'opgeheven';
  assert.equal(wis().geschoond, 1); assert.equal(db.data.rtmail.leiding[0].onderwerp, 'Sollicitatie van (verwijderd)');
});

/* ---------- alles samen ---------- */
const adres = require(path.join(S, 'kern', 'rtmail-adres'));
/* De kern zoals de verwijderroute hem heeft, met in elke collectie een spoor van Wilma en een
   van Bram. Wat er per domein precies gebeurt staat hierboven, en voor het dossier, de vaste
   afspraak, de werklijst en de gastenlijst in test/vergeten-zaakdossiers.test.js. */
function boeken(data) {
  const db = { data }, save = () => {}, boekingenVanZaak = () => [], niets = () => {};
  const { offertes, beoordelingen: vakReviews, afspraken, herinneringen } = require(path.join(S, 'kern', 'vakwerk', 'vergeten'));
  const eigen = require(path.join(S, 'kern', 'eigencollectie'))({ db, domein: 'proef', bezit: { vakOffertes: 'lijst', vakRitmes: 'lijst', vakWachtlijst: 'lijst', vakHerinnerd: 'kaart' } });
  const uitjes = require(path.join(S, 'kern', 'ervaring', 'leden', 'annuleren'))({ db, save, findSupplier: (c) => (db.data.suppliers || []).find((s) => s.code === c), notify: niets, notifySupplier: niets,
    sseToSupplier: niets, sseToOffice: niets, sseToCustomer: niets, ticketsVoorSlot: () => [], id: () => 'x', nu: () => new Date().toISOString(), payVan: () => null });
  return { db, save, crypto, rtmail: { normAdres: (a) => adres.ontleed(a).adres }, accounts: { sleutelVoor: (doel) => 'geheim|' + doel }, ervaringLid: { uitjesVergeet: uitjes.uitjesVergeet },
    mall: { mallAanvragen: require(path.join(S, 'kern', 'mall', 'aanvragen'))({ db, crypto, plek, bijeen: async (werk) => werk(), save }).mallAanvragen },
    vakwerk: { offertesVergeet: offertes({ eigen, boekingenVanZaak }), reviewsVergeet: vakReviews({ db }), afsprakenVergeet: afspraken(eigen, eigen), herinnerdVergeet: herinneringen(eigen) } };
}
const LIJSTEN = ['mallAanvragen', 'reviews', 'vakOffertes', 'vakReviews', 'vakRitmes', 'vakWachtlijst', 'stylingVoorstellen', 'wachtlijsten', 'prijsmeldingen'];
const spoorVan = (key, naam) => ({
  mallAanvragen: [{ id: 'mv-' + key, versie: 1, key, codename: naam, wat: 'Een vraag', status: 'open', reacties: [], verloop: [] }],
  reviews: [{ id: 'r-' + key, supplierCode: 'A', key, codename: naam, score: 4, tekst: 'Een oordeel' }],
  vakOffertes: [{ id: 'o-' + key, supplierCode: 'A', customerKey: key, customerCodename: naam, omschrijving: 'Een klus', status: 'aangevraagd' }],
  vakReviews: [{ supplierCode: 'A', codenaam: naam, dienst: 'Knippen', sterren: 3, tekst: 'Een oordeel' }],
  vakRitmes: [{ id: 'rt-' + key, supplierCode: 'A', customerKey: key, customerCodename: naam, actief: true }],
  vakWachtlijst: [{ id: 'wl-' + key, supplierCode: 'A', customerKey: key, codenaam: naam }],
  vakHerinnerd: { ['A|' + naam + '|d1']: '2026-12-01' },
  vakKlantNotities: { A: { [naam]: 'Een notitie' } },
  rtmailSchrijf: { concepten: [{ id: 'c-' + key, van: adres.adresVoor('zaak', 'A'), naar: adres.adresVoor('rtg', naam), onderwerp: '', tekst: 'Een mail' }], vakken: {} },
  prijsmeldingen: [{ id: 'pm-' + key, codenaam: naam, supplierCode: 'A', status: 'GEMELD', verschilCenten: 100, bewijs: 'Op het bord' }],
  stylingVoorstellen: [{ id: 's-' + key, supplierCode: 'A', key, codenaam: naam, bericht: 'Een voorstel' }],
  wachtlijsten: [{ id: 'w-' + key, doel: 'event:A:e1', supplierCode: 'A', key, codename: naam }],
  prijsmeldingen: [{ id: 'p-' + key, supplierCode: 'A', key, codenaam: naam, bewijs: 'Op het bord', status: 'GEMELD' }],
  aandacht: { A: [{ id: 'a-' + key, key, codename: naam, reden: 'Een hulpvraag' }] },
  suppliers: [{ code: 'A', name: 'A', salon: { volgers: [key] }, klanten: { [key]: { codenaam: naam, voorkeuren: 'Een voorkeur' } }, events: [{ id: 'e1', date: '2099-01-01', guests: [{ key, codename: naam, qty: 1 }] }] }] });
const samen = (a, b) => ({ ...Object.fromEntries(LIJSTEN.map((t) => [t, [...a[t], ...b[t]]])),
  vakHerinnerd: { ...a.vakHerinnerd, ...b.vakHerinnerd }, vakKlantNotities: { A: { ...a.vakKlantNotities.A, ...b.vakKlantNotities.A } }, aandacht: { A: [...a.aandacht.A, ...b.aandacht.A] },
  rtmailSchrijf: { concepten: [...a.rtmailSchrijf.concepten, ...b.rtmailSchrijf.concepten], vakken: {} },
  suppliers: [{ code: 'A', name: 'A', salon: { volgers: [WILMA, BRAM] }, klanten: { ...a.suppliers[0].klanten, ...b.suppliers[0].klanten },
    events: [{ ...a.suppliers[0].events[0], guests: [...a.suppliers[0].events[0].guests, ...b.suppliers[0].events[0].guests] }] }] });
const zaakboeken = (kern) => require(path.join(S, 'kern', 'vergeten', 'zaakboeken'))(kern).wisZaakboeken;

test('11. een wissing gaat langs alle domeinen, en van de ander blijft alles staan', () => {
  const kern = boeken(samen(spoorVan(WILMA, W), spoorVan(BRAM, B)));
  assert.deepEqual(zaakboeken(kern)(WILMA, W), { mallAanvragen: 1, reviews: 1, vakOffertes: 1, vakReviews: 1, vakAfspraken: { ritmes: 1, wachtlijst: 1 }, vakHerinnerd: 1, vakKlantNotities: 1, rtmailSchrijf: 1, rtmail: 0, volgers: 1,
    winkel: { dossiers: 1, apart: 0, paskamer: 0, styling: 1 }, uitjes: { wachtlijst: 1, avonden: 1 }, prijsmeldingen: 1, werklijst: { hulpvragen: 1, klussen: 0, meldingen: 0 } });
  const tekst = JSON.stringify(kern.db.data), vanBram = spoorVan(BRAM, B);
  for (const w of [W, '"' + WILMA + '"', adres.lokaalVan(W)]) assert.equal(tekst.includes(w), false, w);
  /* Van de wachtlijst is ook Bram af: de plek van Wilma kwam vrij en hij stond als eerste. Hij
     krijgt daar een bericht over, net als bij een gewone afmelding. */
  for (const tak of LIJSTEN.filter((t) => t !== 'wachtlijsten')) assert.deepEqual(kern.db.data[tak].at(-1), vanBram[tak][0], tak);
  assert.deepEqual(kern.db.data.wachtlijsten, []);
  for (const tak of ['vakHerinnerd', 'vakKlantNotities', 'rtmailSchrijf', 'aandacht', 'suppliers']) assert.deepEqual(kern.db.data[tak], vanBram[tak], tak);
});

test('12. ontbreekt een vergeetfunctie, dan faalt de wissing luid en is er nog niets gewist', () => {
  for (const [naam, weg] of [['mall.mallAanvragen.vergeet', (k) => { k.mall = {}; }], ['mall.mallAanvragen.vergeet', (k) => { delete k.mall; }],
    ['vakwerk.offertesVergeet', (k) => { delete k.vakwerk.offertesVergeet; }], ['vakwerk.reviewsVergeet', (k) => { delete k.vakwerk.reviewsVergeet; }],
    ['vakwerk.afsprakenVergeet', (k) => { delete k.vakwerk.afsprakenVergeet; }], ['vakwerk.herinnerdVergeet', (k) => { delete k.vakwerk.herinnerdVergeet; }],
    ['ervaringLid.uitjesVergeet', (k) => { delete k.ervaringLid; }], ['accounts.sleutelVoor', (k) => { delete k.accounts.sleutelVoor; }]]) {
    const kern = boeken(spoorVan(WILMA, W)), wis = zaakboeken(kern), voor = JSON.stringify(kern.db.data);
    weg(kern);
    assert.throws(() => wis(WILMA, W), (e) => e.message.includes(naam), naam);
    assert.equal(JSON.stringify(kern.db.data), voor, 'zonder ' + naam + ' is er niets half gewist');
  }
});

test('13. van iemand zonder sporen valt niets te wissen, en er ontstaat geen enkele collectie', () => {
  const kern = boeken({}), tellen = (uit) => Object.values(uit).flatMap((n) => (n && typeof n === 'object' ? tellen(n) : [n]));
  schept(kern.db, () => { const n = tellen(zaakboeken(kern)(WILMA, W)); assert.ok(n.length > 12); assert.equal(n.every((x) => x === 0), true); });
});
