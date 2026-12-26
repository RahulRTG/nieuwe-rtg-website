/* De Finance-afdeling van een zaak (server/kern/marketing/finance.js,
   MARKETING.md par. 6.5): de Invoice Chaser en de Payment Matcher leggen
   alleen voorstellen op de balie, een herinnering dreigt nooit met kosten, en
   alleen een eenduidige koppeling wordt een afboeking.
   Draai: node --test test/marketing-finance.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const finance = require('../server/kern/marketing/finance');
const V = require('../server/kern/marketing/vorm');

const NU = Date.parse('2026-12-20T10:00:00Z');
const F = (id, nummer, totaal, vervaldatum) => ({ id, nummer, klant: 'Stille Reiger', totaal, vervaldatum });

function wereld({ open = [], inkomend = [], dossier = true } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const uitgevoerd = [];
  const stand = { open, inkomend };
  const uitgangen = { facturen: (code, v) => { uitgevoerd.push([code, v.soort, v.factuur.id]); return { ok: true, uitkomst: 'gedaan' }; } };
  const m = maak({ db, save: () => {}, uitgangen, finance: (code) => (code === 'ZAAK' ? stand : null) });
  if (dossier) m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'je' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const balie = () => m.balie.lijst('ZAAK').voorstellen;
  return { m, stand, uitgevoerd, balie };
}

test('1. Invoice Chaser: alleen vervallen facturen, in de aanspreekvorm van de zaak, en niets uitgevoerd', () => {
  const { m, balie, uitgevoerd } = wereld({ open: [F('a', 'F-1', 120, '2026-12-01'), F('b', 'F-2', 50, '2026-12-30'), F('c', 'F-3', 9, null)] });
  const r = m.finance.herinneringen('ZAAK', NU);
  assert.deepEqual(r, { ok: true, gemaakt: 1, overgeslagen: 0, werkos: 0 });
  const v = balie()[0];
  assert.equal(v.soort, 'herinnering');
  assert.equal(v.uitgang, 'facturen');
  assert.equal(v.status, 'wacht');
  assert.deepEqual({ ...v.factuur, bron: undefined }, { id: 'a', nummer: 'F-1', boeking: null, bron: undefined });
  assert.deepEqual(v.factuur.bron, { versie: 1, factuur: { id: 'a', nummer: 'F-1', klant: 'Stille Reiger', klantBron: null, centen: 12000, vervaldatum: '2026-12-01' }, boeking: null });
  assert.equal(v.bron.agent, 'invoice-chaser');
  assert.match(v.concept, /^Hoi,/);
  assert.match(v.concept, /factuur F-1 nog open: € 120,00, te betalen uiterlijk 2026-12-01/);
  assert.match(v.concept, /onderweg; dan kan je dit bericht/);
  assert.deepEqual(v.treffers, []);
  assert.deepEqual(uitgevoerd, []);
});

test('2. dezelfde factuur krijgt geen tweede herinnering zolang er een wacht of hij net is goedgekeurd', () => {
  const w = wereld({ open: [F('a', 'F-1', 120, '2026-12-01')] });
  w.m.finance.herinneringen('ZAAK', NU);
  assert.deepEqual(w.m.finance.herinneringen('ZAAK', NU), { ok: true, gemaakt: 0, overgeslagen: 1, werkos: 0 });
  const gelezen = w.balie()[0];
  const id = gelezen.id;
  assert.equal(w.m.balie.beslis('ZAAK', { id, actie: 'goedkeuren', gezienConcept: gelezen.concept }, 'mgr').voorstel.uitgevoerd, true);
  assert.deepEqual(w.uitgevoerd, [['ZAAK', 'herinnering', 'a']]);
  assert.equal(w.m.finance.herinneringen('ZAAK', Date.now() + 13 * 86400000).gemaakt, 0, 'binnen veertien dagen niet opnieuw');
  assert.equal(w.m.finance.herinneringen('ZAAK', Date.now() + 15 * 86400000).gemaakt, 1, 'daarna wel');
});

test('3. een herinnering met boete, incassokosten of rente gaat niet langs de balie; een post wel', () => {
  const { m, balie } = wereld({ open: [F('a', 'F-1', 120, '2026-12-01')], dossier: false });
  m.finance.herinneringen('ZAAK', NU);
  const v = balie()[0];
  assert.equal(v.bron.dossierversie, null, 'finance werkt zonder merkdossier');
  assert.match(v.concept, /^Goedendag,/, 'zonder dossier de u-vorm');
  const aangepast = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: v.concept + '\nAnders volgen incassokosten en wettelijke rente.' }, 'mgr');
  assert.deepEqual(aangepast.voorstel.treffers.map((t) => t.id), ['geen-kosten']);
  const nee = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: aangepast.voorstel.concept }, 'mgr');
  assert.equal(nee.status, 422);
  assert.deepEqual(V.toets('Geen boete bij annuleren.', null, 'post'), [], 'de regel geldt alleen voor herinneringen');
  assert.deepEqual(V.toets('Er volgt een boete.', null, 'herinnering').map((t) => t.id), ['geen-kosten']);
});

test('4. uit een verzoek kan niemand een financevoorstel maken, en finance geen merkvoorstel', () => {
  const { m } = wereld();
  for (const body of [{ soort: 'herinnering', uitgang: 'facturen', concept: 'x' }, { soort: 'afboeking', uitgang: 'facturen', concept: 'x' },
    { soort: 'post', uitgang: 'facturen', concept: 'x' }]) {
    assert.equal(m.balie.voorstel('ZAAK', body, 'mgr').status, 400, JSON.stringify(body));
  }
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'x' }, 'mgr', { factuur: 'a' }).status, 400);
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Hallo.' }, 'mgr').ok, true, 'marketing blijft werken');
});

test('5. Payment Matcher: kenmerk en bedrag, of alleen het bedrag als dat eenduidig is', () => {
  const { m, balie, uitgevoerd } = wereld({
    open: [F('a', 'F-1', 120, '2026-12-01'), F('b', 'F-2', 50, '2026-12-01'), F('c', 'F-3', 75.5, '2026-12-01')],
    inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 12000, oms: 'betaling f-1' }, { id: 'B2', at: '2026-12-19T09:00:00Z', centen: 7550, oms: 'bedankt' }]
  });
  assert.deepEqual(m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 2, nietEenduidig: 0 });
  const [twee, een] = balie();
  assert.deepEqual({ ...een.factuur, bron: undefined }, { id: 'a', nummer: 'F-1', boeking: 'B1', bron: undefined });
  assert.equal(een.factuur.bron.boeking.centen, 12000);
  assert.match(een.concept, /Betaling van € 120,00 op 2026-12-18 \("betaling f-1"\) hoort waarschijnlijk bij factuur F-1 \(Stille Reiger\)/);
  assert.match(een.concept, /Grond: het factuurnummer staat in de omschrijving en het bedrag klopt/);
  assert.deepEqual({ ...twee.factuur, bron: undefined }, { id: 'c', nummer: 'F-3', boeking: 'B2', bron: undefined });
  assert.equal(twee.factuur.bron.boeking.id, 'B2');
  assert.match(twee.concept, /Grond: alleen het bedrag klopt; kijk de omschrijving na/);
  assert.equal(twee.bron.agent, 'payment-matcher');
  assert.deepEqual(m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 0 }, 'een boeking en een factuur maar een keer');
  assert.deepEqual(uitgevoerd, []);
  m.balie.beslis('ZAAK', { id: een.id, actie: 'goedkeuren', gezienConcept: een.concept }, 'mgr');
  assert.deepEqual(uitgevoerd, [['ZAAK', 'afboeking', 'a']]);
});

test('6. twee facturen of twee boekingen met hetzelfde bedrag: geen gok', () => {
  const twee = wereld({ open: [F('a', 'F-1', 50, '2026-12-01'), F('b', 'F-2', 50, '2026-12-01')],
    inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: '' }] });
  assert.deepEqual(twee.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 1 });
  const dubbel = wereld({ open: [F('a', 'F-1', 50, '2026-12-01')],
    inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: '' }, { id: 'B2', at: '2026-12-19T09:00:00Z', centen: 5000, oms: '' }] });
  assert.deepEqual(dubbel.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 2 });
  const kenmerk = wereld({ open: [F('a', 'F-1', 50, '2026-12-01'), F('b', 'F-2', 50, '2026-12-01')],
    inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: 'F-2' }, { id: 'B2', at: '2026-12-19T09:00:00Z', centen: 4999, oms: 'F-1' }] });
  assert.deepEqual(kenmerk.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 1, nietEenduidig: 0 }, 'het kenmerk beslist; een cent verschil niet');
  assert.equal(kenmerk.balie()[0].factuur.id, 'b');
});

test('7. de tekst van een herinnering los, in beide vormen', () => {
  const t = finance({}).herinneringTekst;
  const u = t({ nummer: 'F-9', totaal: 10 }, 'u');
  assert.match(u, /^Goedendag,\n\nVolgens onze administratie staat factuur F-9 nog open: € 10,00\.\n/);
  assert.match(u, /Zou u het bedrag willen overmaken onder vermelding van F-9\? Heeft u een vraag/);
  assert.match(t({ nummer: 'F-9', totaal: 10 }, 'je'), /Zou je het bedrag .* Heb je een vraag/);
  assert.deepEqual(V.toets(u, null, 'herinnering'), []);
});

test('8. een goedgekeurde herinnering wordt niet hergebruikt als marketing', () => {
  const w = wereld({ open: [F('a', 'F-1', 120, '2026-12-01')] });
  w.m.finance.herinneringen('ZAAK', NU);
  const gelezen = w.balie()[0];
  const id = gelezen.id;
  w.m.balie.beslis('ZAAK', { id, actie: 'goedkeuren', gezienConcept: gelezen.concept }, 'mgr');
  const r = w.m.repurposer.hergebruik('ZAAK', { id }, 'mgr');
  assert.equal(r.status, 409);
  assert.match(r.error, /finance-, support-, pipeline-, delivery- of outreachvoorstel/);
  assert.equal(w.balie().length, 1);
});

/* Integratiegrens: echte marketing, kanalentoegang, facturatie en RTMAIL-concepten
   op mutable geheugenrecords. save telt alleen aanroepen. Geen HTTP-, SQLite-,
   PostgreSQL-, multiworker- of duurzame-commitclaim uit deze fixture. */
function echteFinance() {
  const crypto = require('node:crypto');
  const zaak = { code: 'ZAAK', name: 'Proefzaak', land: 'NL' };
  const db = { data: { suppliers: [zaak], factuurTeller: 0,
    facturen: [{ id: 'f1', nummer: 'F-1', verkoper: { code: 'ZAAK' }, koper: { codenaam: 'Stille Reiger', key: 'lid-1' },
      totaal: 120, betaald: false, vervaldatum: '2026-12-01' }],
    bankRekeningen: { eigen: { codenaam: 'zaak:ZAAK', iban: 'ZAAK-IBAN' } },
    bankBoekingen: [{ id: 'b1', at: new Date().toISOString(), van: 'KLANT-IBAN', naar: 'ZAAK-IBAN', centen: 12000, oms: 'betaling F-1' }] } };
  let saves = 0;
  const save = () => { saves++; };
  const facturatie = require('../server/kern/facturatie').maakFacturatie({ db, save, crypto, findSupplier: () => zaak });
  const rtmailSchrijf = require('../server/kern/rtmail-schrijf')({ db, save, crypto });
  const { zaakKanalen } = require('../server/opzet/kanalentoegang')({ db: () => db, facturatie: () => facturatie, rtmailSchrijf: () => rtmailSchrijf });
  let m;
  const uitgangen = require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen }, null, (code, v) => m.finance.controleer(code, v));
  m = maak({ db, save, uitgangen, finance: code => zaakKanalen.financeStand(code) });
  const lees = () => structuredClone(m.balie.lijst('ZAAK').voorstellen[0]);
  return { db, m, facturatie, uitgangen, lees, saves: () => saves };
}

const bronWijzigingen = [
  ['factuurtotaal', w => { w.db.data.facturen[0].totaal = 121; }],
  ['factuurnummer', w => { w.db.data.facturen[0].nummer = 'F-2'; }],
  ['klantcodenaam', w => { w.db.data.facturen[0].koper.codenaam = 'Andere Gast'; }],
  ['klantsleutel', w => { w.db.data.facturen[0].koper.key = 'lid-2'; }],
  ['klantzaak', w => { w.db.data.facturen[0].koper.supplierCode = 'ANDER'; }],
  ['vervaldatum', w => { w.db.data.facturen[0].vervaldatum = '2027-01-01'; }],
  ['andere zaak', w => { w.db.data.facturen[0].verkoper.code = 'ANDER'; }],
  ['reeds betaald', w => { w.db.data.facturen[0].betaald = true; }],
  ['factuur ontbreekt', w => { w.db.data.facturen.length = 0; }],
  ['dubbele factuuridentiteit', w => { w.db.data.facturen.push(structuredClone(w.db.data.facturen[0])); }],
  ['bankboeking ontbreekt', w => { w.db.data.bankBoekingen.length = 0; }],
  ['bankbedrag', w => { w.db.data.bankBoekingen[0].centen = 11999; }],
  ['bankreferentie', w => { w.db.data.bankBoekingen[0].oms = 'andere factuur'; }],
  ['banktijd', w => { w.db.data.bankBoekingen[0].at = new Date(Date.now() - 86400000).toISOString(); }],
  ['rekeningherkomst', w => { w.db.data.bankBoekingen[0].van = 'ANDERE-KLANT'; }],
  ['rekening buiten zaak', w => { w.db.data.bankBoekingen[0].naar = 'ANDERE-ZAAK'; }],
  ['dubbele bankidentiteit', w => { w.db.data.bankBoekingen.push(structuredClone(w.db.data.bankBoekingen[0])); }],
  ['oud voorstel zonder bronbinding', w => { delete w.db.data.marketingbalie.ZAAK[0].factuur.bron; }]
];
for (const [naam, wijzig] of bronWijzigingen) test('Marketing: gewijzigde ' + naam + ' weigert finance voor besluit en effect', () => {
  const w = echteFinance();
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  const gezien = w.lees();
  wijzig(w);
  const voor = structuredClone(w.db.data), saves = w.saves();
  const r = w.m.balie.beslis('ZAAK', { id: gezien.id, actie: 'goedkeuren', gezienConcept: gezien.concept }, 'manager');
  assert.equal(r.status, 409, JSON.stringify(r));
  assert.deepEqual(w.db.data, voor, 'weigering verandert ook de balie en het journaal niet');
  assert.equal(w.saves(), saves, 'geen save of afboeking');
  assert.equal(w.lees().status, 'wacht');
  /* Ook de uitgang zelf weigert als hij buiten beslis wordt aangeroepen. */
  const rechtstreeks = w.uitgangen.facturen('ZAAK', w.lees());
  assert.equal(rechtstreeks.status, 409);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.saves(), saves);
});

test('Marketing: dezelfde actuele binding boekt uitsluitend de eigen factuur af via de bestaande eigenaar', () => {
  const w = echteFinance();
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  const v = w.lees();
  assert.equal(JSON.stringify(v).includes('KLANT-IBAN'), false, 'de balie bewaart geen tweede rekeningkopie');
  const voor = structuredClone(w.db.data), saves = w.saves();
  assert.equal(w.uitgangen.facturen.controleer('ZAAK', v), null);
  assert.deepEqual(w.db.data, voor, 'voorcontrole is puur');
  assert.equal(w.saves(), saves);
  const r = w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager');
  assert.equal(r.voorstel.uitgevoerd, true);
  assert.equal(w.db.data.facturen[0].betaald, true);
  assert.ok(w.db.data.facturen[0].betaaldAt);
  assert.deepEqual(w.db.data.bankBoekingen, voor.bankBoekingen, 'dit voorstel verandert geen bankgeld');
  assert.equal(w.facturatie.factuurBetaald('f1', 'ZAAK', false).ok, true, 'gewone handmatige correctie blijft beschikbaar');
  assert.equal(w.db.data.facturen[0].betaald, false);
});

test('Marketing: veranderde herinneringsfactuur moet opnieuw voorbereid worden en levert alleen een concept', () => {
  const w = echteFinance();
  assert.equal(w.m.finance.herinneringen('ZAAK', NU).gemaakt, 1);
  const v = w.lees();
  w.db.data.facturen[0].totaal = 125;
  const voor = structuredClone(w.db.data), saves = w.saves();
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager').status, 409);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.saves(), saves);
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'manager').ok, true);
  assert.equal(w.m.finance.herinneringen('ZAAK', NU).gemaakt, 1);
  const nieuw = w.lees();
  assert.match(nieuw.concept, /125,00/);
  const r = w.m.balie.beslis('ZAAK', { id: nieuw.id, actie: 'goedkeuren', gezienConcept: nieuw.concept }, 'manager');
  assert.equal(r.voorstel.uitgevoerd, true);
  assert.equal(r.voorstel.afhandeling, 'concept');
  assert.equal(w.db.data.facturen[0].betaald, false);
  assert.equal(w.db.data.rtmailSchrijf.concepten.length, 1);
  assert.equal(w.db.data.rtmailSchrijf.concepten[0].naar, undefined);
  assert.equal(w.db.data.rtmail, undefined, 'er is geen bezorgd bericht');
});

test('Marketing: uitsluitend de naam van een externe factuurklant wijzigen breekt de bronbinding', () => {
  const w = echteFinance();
  w.db.data.facturen[0].koper = { naam: 'Externe Opdrachtgever Een' };
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  const v = w.lees();
  assert.equal(JSON.stringify(v).includes('Externe Opdrachtgever Een'), false, 'de balie bewaart geen externe klantnaam');
  assert.match(v.factuur.bron.factuur.klantBron, /^[a-f0-9]{64}$/);
  w.db.data.facturen[0].koper.naam = 'Externe Opdrachtgever Twee';
  const voor = structuredClone(w.db.data), saves = w.saves();
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager').status, 409);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.saves(), saves);
});

for (const tweede of ['factuur', 'bankboeking']) test('Marketing: een later verschenen tweede ' + tweede + ' maakt een bedragkoppeling onzeker', () => {
  const w = echteFinance();
  w.db.data.bankBoekingen[0].oms = 'Bedankt';
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  const v = w.lees();
  if (tweede === 'factuur') w.db.data.facturen.push({ ...structuredClone(w.db.data.facturen[0]), id: 'f2', nummer: 'F-2' });
  else w.db.data.bankBoekingen.push({ ...structuredClone(w.db.data.bankBoekingen[0]), id: 'b2' });
  const voor = structuredClone(w.db.data), saves = w.saves();
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager').status, 409);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.saves(), saves);
});

test('Marketing: een andere reeds gekoppelde betaling blijft buiten de vrije bronset', () => {
  const w = echteFinance();
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  const eerste = w.lees();
  assert.equal(w.m.balie.beslis('ZAAK', { id: eerste.id, actie: 'goedkeuren', gezienConcept: eerste.concept }, 'manager').voorstel.uitgevoerd, true);
  w.db.data.facturen.push({ id: 'f2', nummer: 'F-2', verkoper: { code: 'ZAAK' }, koper: { codenaam: 'Tweede Gast' }, totaal: 120, betaald: false, vervaldatum: '2026-12-01' });
  w.db.data.bankBoekingen.push({ ...structuredClone(w.db.data.bankBoekingen[0]), id: 'b2', oms: 'Bedankt' });
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  const tweede = w.lees();
  assert.equal(tweede.factuur.id, 'f2');
  assert.equal(w.m.balie.beslis('ZAAK', { id: tweede.id, actie: 'goedkeuren', gezienConcept: tweede.concept }, 'manager').voorstel.uitgevoerd, true);
  assert.ok(w.db.data.facturen.every(f => f.betaald));
});

test('Marketing: F-10 is geen volledige nummermatch voor F-1 tussen twee gelijke facturen', () => {
  const w = echteFinance();
  w.db.data.facturen.push({ ...structuredClone(w.db.data.facturen[0]), id: 'f2', nummer: 'F-2' });
  for (const oms of ['betaling F-10', 'betaling XF-1', 'betaling F-1/02', 'betaling F-1extra']) {
    w.db.data.bankBoekingen[0].oms = oms;
    const voor = structuredClone(w.db.data), saves = w.saves();
    assert.deepEqual(w.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 1 }, oms);
    assert.deepEqual(w.db.data, voor);
    assert.equal(w.saves(), saves);
  }
  w.db.data.bankBoekingen[0].oms = 'betaling (F-1).';
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1, 'volledige referentie met omliggende leestekens blijft geldig');
  const v = w.lees();
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager').voorstel.uitgevoerd, true);
  assert.equal(w.db.data.facturen[0].betaald, true);
  assert.equal(w.db.data.facturen[1].betaald, false);
});

test('Marketing: een oud gebonden voorstel met een foutieve deelnummermatch wordt niet afgeboekt', () => {
  const w = echteFinance();
  w.db.data.facturen.push({ ...structuredClone(w.db.data.facturen[0]), id: 'f2', nummer: 'F-2' });
  assert.equal(w.m.finance.koppelen('ZAAK').gemaakt, 1);
  /* Alleen deze historische fixture wordt aangepast: de oude includes-keuze
     kon deze inhoud met een overeenkomende bronbinding hebben opgeslagen. */
  const oud = w.db.data.marketingbalie.ZAAK[0];
  w.db.data.bankBoekingen[0].oms = 'betaling F-10';
  oud.factuur.bron.boeking.oms = 'betaling F-10';
  oud.concept = oud.concept.replace('("betaling F-1")', '("betaling F-10")');
  const v = w.lees(), voor = structuredClone(w.db.data), saves = w.saves();
  assert.equal(v.factuur.bron.boeking.oms, w.db.data.bankBoekingen[0].oms, 'de bronbinding op zichzelf is actueel');
  assert.equal(w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager').status, 409);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.saves(), saves);
});

test('9. een factuur die Werk OS in de laatste veertien dagen herinnerde, krijgt geen tweede herinnering', () => {
  const vers = { ...F('a', 'F-1', 120, '2026-11-01'), laatsteHerinnering: '2026-12-15' };
  const oud = { ...F('b', 'F-2', 60, '2026-11-01'), laatsteHerinnering: '2026-11-20' };
  const { m, balie } = wereld({ open: [vers, oud] });
  assert.deepEqual(m.finance.herinneringen('ZAAK', NU), { ok: true, gemaakt: 1, overgeslagen: 1, werkos: 1 });
  assert.deepEqual(balie().map((v) => v.factuur.id), ['b']);
});

test('10. Invoice Writer: een opdracht wordt een factuurvoorstel; goedkeuren wacht op de boeking en legt de uitkomst vast', async () => {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const geboekt = [];
  let faal = false;
  const uitgangen = { facturen: (code, v) => Promise.resolve().then(() => {
    if (faal) throw new Error('de kluis antwoordt niet');
    geboekt.push([code, v.concept]);
    return { ok: true, uitkomst: 'factuur F-9 geboekt' };
  }) };
  const m = maak({ db, save: () => {}, uitgangen, finance: () => ({ open: [], inkomend: [] }) });
  assert.equal(m.finance.factuurVoorstel('ZAAK', 'maak een factuur, 3 uur a 80 euro').status, 400);
  const r = m.finance.factuurVoorstel('ZAAK', 'maak een factuur voor Gouden Vos, 3 uur consult a 80 euro');
  assert.equal(r.voorstel.soort, 'factuur');
  assert.equal(r.voorstel.bron.agent, 'invoice-writer');
  assert.deepEqual(geboekt, [], 'een voorstel boekt niets');
  const aangepast = m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'aanpassen', gezienConcept: r.voorstel.concept, concept: r.voorstel.concept.replace('Aantal: 3', 'Aantal: 2') }, 'mgr');
  const ok = await m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren', gezienConcept: aangepast.voorstel.concept }, 'mgr');
  assert.equal(ok.voorstel.uitgevoerd, true);
  assert.equal(ok.voorstel.uitkomst, 'factuur F-9 geboekt');
  assert.match(geboekt[0][1], /Aantal: 2/, 'geboekt wordt wat er na de aanpassing staat');
  faal = true;
  const tweede = m.finance.factuurVoorstel('ZAAK', 'maak een factuur voor Gouden Vos, 1 keer consult a 80 euro');
  const nee = await m.balie.beslis('ZAAK', { id: tweede.voorstel.id, actie: 'goedkeuren', gezienConcept: tweede.voorstel.concept }, 'mgr');
  assert.equal(nee.error, 'de kluis antwoordt niet');
  assert.equal(m.balie.lijst('ZAAK').voorstellen.find(v => v.id === tweede.voorstel.id).status, 'wacht');
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'factuur', uitgang: 'facturen', concept: 'Factuur voor: X' }, 'mgr').status, 400, 'niet uit een verzoek');
});
