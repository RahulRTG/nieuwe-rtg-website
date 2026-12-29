/* De Finance-afdeling van een zaak (server/kern/marketing/finance.js en, voor
   de Payment Matcher, finance-koppelen.js; MARKETING.md par. 6.5): de Invoice
   Chaser en de Payment Matcher leggen alleen voorstellen op de balie, een
   herinnering dreigt nooit met kosten, en alleen een eenduidige koppeling wordt
   een afboeking.
   Draai: node --test test/marketing-finance.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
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
  assert.deepEqual(v.factuur, { id: 'a', nummer: 'F-1', boeking: null, bedrag: 120, sinds: '2026-12-01' });
  assert.equal(v.bron.agent, 'invoice-chaser');
  assert.match(v.concept, /^Hoi,/);
  assert.match(v.concept, /factuur F-1 nog open: € 120,00, te betalen uiterlijk 1-12-2026\./);
  assert.match(v.concept, /onderweg; dan kan je dit bericht/);
  assert.deepEqual(v.treffers, []);
  assert.deepEqual(uitgevoerd, []);
});

test('2. dezelfde factuur krijgt geen tweede herinnering zolang er een wacht of hij net is goedgekeurd', () => {
  const w = wereld({ open: [F('a', 'F-1', 120, '2026-12-01')] });
  w.m.finance.herinneringen('ZAAK', NU);
  assert.deepEqual(w.m.finance.herinneringen('ZAAK', NU), { ok: true, gemaakt: 0, overgeslagen: 1,
    waarom: '1 overgeslagen omdat er al een herinnering wacht of net is goedgekeurd.', werkos: 0 });
  const id = w.balie()[0].id;
  assert.equal(w.m.balie.beslis('ZAAK', { id, actie: 'goedkeuren' }, 'mgr').voorstel.uitgevoerd, true);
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
  const aangepast = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', concept: v.concept + '\nAnders volgen incassokosten en wettelijke rente.' }, 'mgr');
  assert.deepEqual(aangepast.voorstel.treffers.map((t) => t.id), ['geen-kosten']);
  const nee = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: aangepast.voorstel.versie }, 'mgr');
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
  assert.deepEqual(een.factuur, { id: 'a', nummer: 'F-1', boeking: 'B1' });
  assert.match(een.concept, /Betaling van € 120,00 op 18-12-2026 \("betaling f-1"\) hoort waarschijnlijk bij factuur F-1 \(Stille Reiger\)/);
  assert.match(een.concept, /Grond: het factuurnummer staat in de omschrijving en het bedrag klopt/);
  assert.deepEqual(twee.factuur, { id: 'c', nummer: 'F-3', boeking: 'B2' });
  assert.match(twee.concept, /Grond: alleen het bedrag klopt; kijk de omschrijving na/);
  assert.equal(twee.bron.agent, 'payment-matcher');
  assert.deepEqual(m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 0 }, 'een boeking en een factuur maar een keer');
  assert.deepEqual(uitgevoerd, []);
  m.balie.beslis('ZAAK', { id: een.id, actie: 'goedkeuren' }, 'mgr');
  assert.deepEqual(uitgevoerd, [['ZAAK', 'afboeking', 'a']]);
});

test('6. twee facturen of twee boekingen met hetzelfde bedrag: geen gok', () => {
  const twee = wereld({ open: [F('a', 'F-1', 50, '2026-12-01'), F('b', 'F-2', 50, '2026-12-01')],
    inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: '' }] });
  const zin = (n) => n + (n === 1 ? ' betaling past' : ' betalingen passen') + ' niet eenduidig: meer facturen of meer betalingen hebben hetzelfde bedrag. Koppel ze zelf bij Facturen.';
  assert.deepEqual(twee.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 1, waarom: zin(1) });
  const dubbel = wereld({ open: [F('a', 'F-1', 50, '2026-12-01')],
    inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: '' }, { id: 'B2', at: '2026-12-19T09:00:00Z', centen: 5000, oms: '' }] });
  assert.deepEqual(dubbel.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 2, waarom: zin(2) });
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
  const id = w.balie()[0].id;
  w.m.balie.beslis('ZAAK', { id, actie: 'goedkeuren' }, 'mgr');
  const r = w.m.repurposer.hergebruik('ZAAK', { id }, 'mgr');
  assert.equal(r.status, 409);
  assert.match(r.error, /Alleen een post, een mail of een stuk van de site/);
  assert.equal(w.balie().length, 1);
});

test('9. een factuur die Werk OS in de laatste veertien dagen herinnerde, krijgt geen tweede herinnering', () => {
  const vers = { ...F('a', 'F-1', 120, '2026-11-01'), laatsteHerinnering: '2026-12-15' };
  const oud = { ...F('b', 'F-2', 60, '2026-11-01'), laatsteHerinnering: '2026-11-20' };
  const { m, balie } = wereld({ open: [vers, oud] });
  assert.deepEqual(m.finance.herinneringen('ZAAK', NU), { ok: true, gemaakt: 1, overgeslagen: 1,
    waarom: '1 overgeslagen omdat Werk OS er de laatste veertien dagen al aan herinnerde.', werkos: 1 });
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
  const na = m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'aanpassen', concept: r.voorstel.concept.replace('Aantal: 3', 'Aantal: 2') }, 'mgr').voorstel;
  assert.match(na.concept, /\nTotaal inclusief btw: 160,00$/, 'het totaal rekent mee met de aanpassing');
  /* Alleen het totaal wijzigen boekt geen 2 x 80 achter zijn rug om. `na` is de levende kaart. */
  const goed = na.concept, pasAan = (concept) => m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'aanpassen', versie: na.versie, concept }, 'mgr');
  pasAan(goed.replace('160,00', '150,00'));
  assert.match(na.concept, /\nTotaal inclusief btw: 150,00$/);
  assert.match(na.treffers[0].regel, /"150,00" als totaal, en 2 x 80,00 is 160,00/);
  assert.equal(m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren', versie: na.versie }, 'mgr').status, 422);
  assert.deepEqual(pasAan(goed).voorstel.treffers, []);
  const ok = await m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren', versie: na.versie }, 'mgr');
  assert.equal(ok.voorstel.uitgevoerd, true);
  assert.equal(ok.voorstel.uitkomst, 'factuur F-9 geboekt');
  assert.match(geboekt[0][1], /Aantal: 2/, 'geboekt wordt wat er na de aanpassing staat');
  faal = true;
  const tweede = m.finance.factuurVoorstel('ZAAK', 'maak een factuur voor Gouden Vos, 1 keer consult a 80 euro');
  const nee = await m.balie.beslis('ZAAK', { id: tweede.voorstel.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(nee.status, 500, 'een uitgang die stukgaat is een fout van de server, geen besluit');
  assert.match(nee.error, /Kijk eerst na of het al is aangekomen/);
  assert.equal(nee.error.includes('kluis'), false, 'de foutmelding van binnen gaat niet naar het scherm');
  assert.deepEqual([nee.voorstel.status, nee.voorstel.uitgevoerd, nee.voorstel.poging.nr], ['wacht', false, 1]);
  faal = false;
  assert.equal((await m.balie.beslis('ZAAK', { id: tweede.voorstel.id, actie: 'goedkeuren' }, 'mgr')).voorstel.uitgevoerd, true, 'opnieuw proberen kan');
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'factuur', uitgang: 'facturen', concept: 'Factuur voor: X' }, 'mgr').status, 400, 'niet uit een verzoek');
});

test('11. ging het na het boeken mis, dan vindt een tweede goedkeuring dezelfde factuur en maakt hij geen tweede', async () => {
  const data = { suppliers: [{ code: 'ZAAK', name: 'De Zaak' }, { code: 'BUUR', name: 'De Buur' }], facturen: [] };
  const ja = () => true;
  const boekVast = async (f, codenaam, { actueel }) => {
    const factuur = { id: 'f' + data.facturen.length, nummer: 'N' + (data.facturen.length + 1), koper: f.koper.naam, totaal: 25, vervaldatum: '2027-01-05', verkoper: { code: f.verkoperCode }, ref: f.ref };
    if (actueel() !== true) return { error: 'Uw bevoegdheid voor deze factuur is veranderd.' };
    data.facturen.push(factuur);
    return { factuur };
  };
  const ingang = require('../server/opzet/kanalentoegang-finance')({ db: () => ({ data }), facturatie: () => ({ boekVast }) });
  const plan = require('../server/kern/facturatie/plan').tekst({ koper: 'Stille Reiger', omschrijving: 'Onderhoud', aantal: 1, stuk: 25 });
  const een = await ingang.factuurBoeken('ZAAK', plan, 'mv-1', ja);
  assert.equal(een.uitkomst, 'factuur N1 geboekt: EUR 25.00 inclusief btw, te betalen uiterlijk 5-1-2027');
  assert.equal(data.facturen[0].ref, 'balie:mv-1', 'de factuur draagt het voorstel als herkomst');
  assert.deepEqual(await ingang.factuurBoeken('ZAAK', plan, 'mv-1', ja), { ok: true, uitkomst: 'factuur N1 was al geboekt; er is geen tweede gemaakt' });
  assert.equal(data.facturen.length, 1);
  assert.match((await ingang.factuurBoeken('ZAAK', plan, 'mv-2', ja)).uitkomst, /^factuur N2 geboekt/, 'een ander voorstel is een andere factuur');
  assert.match((await ingang.factuurBoeken('BUUR', plan, 'mv-1', ja)).uitkomst, /^factuur N3 geboekt/, 'en het voorstel van een andere zaak telt niet');
  /* Zonder actueel gezag gebeurt er niets, ook niet als het pas tijdens het wachten op de kluis wegviel. */
  let keer = 0;
  assert.match((await ingang.factuurBoeken('ZAAK', plan, 'mv-3')).error, /bevoegdheid/);
  assert.match((await ingang.factuurBoeken('ZAAK', plan, 'mv-3', () => false)).error, /bevoegdheid/);
  assert.match((await ingang.factuurBoeken('ZAAK', plan, 'mv-3', () => keer++ === 0)).error, /bevoegdheid/);
  assert.equal(data.facturen.length, 3);
});

test('12. wie de herinneringen afwijst en nog eens klikt, krijgt eerst de facturen die nog niet aan de beurt waren', () => {
  const w = wereld({ open: Array.from({ length: 25 }, (_, i) => F('f' + i, 'F-' + i, 100 + i, '2026-11-01')) });
  const druk = () => {
    const r = w.m.finance.herinneringen('ZAAK', NU), ids = w.balie().filter((v) => v.status === 'wacht').map((v) => v.factuur.id).reverse();
    for (const v of w.balie()) if (v.status === 'wacht') w.m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'mgr');
    return { r, ids };
  };
  const een = druk(), twee = druk(), drie = druk();
  assert.match(een.r.waarom, /^5 overgeslagen omdat er hooguit 20 per keer bij komen \(behandel deze en klik dan nog eens\)\.$/);
  assert.deepEqual(twee.ids.slice(0, 6), ['f20', 'f21', 'f22', 'f23', 'f24', 'f0'], 'eerst nummer 21 tot en met 25, dan pas wat al is afgewezen');
  assert.deepEqual(drie.ids.slice(0, 5), ['f15', 'f16', 'f17', 'f18', 'f19'], 'en daarna het langst geleden afgewezene');
  assert.deepEqual([twee.ids.length, drie.ids.length], [20, 20], 'er valt niets af');
});

/* De handelsketen zet `koperVoldaanOp` op een factuur zodra de koper meldt dat hij heeft
   betaald. Afboeken doet alleen de verkoper, dus de factuur blijft open. Tot 27 december
   2026 maande de Chaser die koper dan alsnog. */
test('13. meldde de koper dat hij heeft voldaan, dan krijgt hij geen herinnering en leest de verkoper wat hij kan doen', () => {
  const rij = (id, extra) => ({ id, nummer: 'F-' + id, totaal: 240, betaald: false, datum: '2026-11-15', vervaldatum: '2026-12-01',
    verkoper: { code: 'ZAAK' }, koper: { supplierCode: 'BUUR', codenaam: 'Buur' }, ...extra });
  const facturen = [rij('1', { koperVoldaanOp: '2026-12-10T09:00:00.000Z' }), rij('2'),
    rij('3', { koperVoldaanOp: '2026-12-10T09:00:00.000Z', herinneringen: [{ datum: '2026-12-02' }] })];
  const { open } = require('../server/opzet/kanalentoegang-finance')({ db: () => ({ data: { facturen } }) }).financeStand('ZAAK', NU);
  assert.deepEqual(open.map((f) => f.koperVoldaanOp), ['2026-12-10T09:00:00.000Z', undefined, '2026-12-10T09:00:00.000Z'], 'de ingang geeft de melding door');
  const { m, balie } = wereld({ open });
  const r = m.finance.herinneringen('ZAAK', NU);
  assert.deepEqual(balie().map((v) => v.factuur.id), ['2'], 'tegenproef: wie niets meldde wel');
  assert.deepEqual([r.gemaakt, r.overgeslagen], [1, 2]);
  assert.equal(r.waarom, '2 overgeslagen: 1 omdat de koper meldde dat hij heeft voldaan (kijk na of het geld binnen is en kies bij Facturen Betaald of Toch niet betaald); ' +
    '1 omdat de koper meldde dat hij heeft voldaan (kijk na of het geld binnen is en leg dat vast in Werk OS, of kies bij Facturen Toch niet betaald).', 'een factuur met een herinnering uit Werk OS handelt u ook daar af');
});

/* De Payment Matcher met de echte facturatie, de echte ingang en de echte uitgang:
   boeken, betalen, "Toch niet betaald" en opnieuw koppelen. */
function kassa() {
  const db = { data: { facturen: [], suppliers: [{ code: 'ZAAK', name: 'De Zaak' }], bankRekeningen: { A: { iban: 'A', codenaam: 'zaak:ZAAK' } }, bankBoekingen: [] } };
  /* Factureren gaat alleen door de fysieke collectiepoort; deze werkt op dezelfde rijen. */
  const bewerkCollectie = async (vorm, werk) => {
    const w = Object.fromEntries(Object.keys(vorm).map((k) => [k, db.data[k] ?? 0])), bestaat = Object.fromEntries(Object.keys(vorm).map((k) => [k, true]));
    const r = werk(w, { bestaat });
    Object.assign(db.data, w);
    return r;
  };
  const boeken = require('../server/kern/facturatie').maakFacturatie({ db, save: () => {}, crypto, bewerkCollectie, findSupplier: (code) => ({ code, name: code }), inBundel: () => true, factuur: require('../server/kern/factuur') });
  const bron = require('../server/opzet/kanalentoegang-finance')({ db: () => db, facturatie: () => boeken });
  const zaakKanalen = { ...bron, financeStand: (code) => bron.financeStand(code, NU) };
  const m = maak({ db, save: () => {}, uitgangen: require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen }), finance: zaakKanalen.financeStand });
  const factuur = async (datum, stuk = 100, koper = { naam: 'Gouden Vos', codenaam: 'Gouden Vos' }) => {
    const f = boeken.vind((await boeken.boek({ soort: 'dienst', verkoperCode: 'ZAAK', koper, methode: 'factuur',
      regels: [{ omschrijving: 'Abonnement', aantal: 1, stuk, btw: 21 }] })).factuur.id);
    return Object.assign(f, { datum, vervaldatum: '2026-12-31' });
  };
  const betaling = (id, at, oms = '', centen = 10000) => db.data.bankBoekingen.push({ id, van: 'X', naar: 'A', centen, oms, at });
  const wacht = () => m.balie.lijst('ZAAK').voorstellen.filter((v) => v.status === 'wacht').map((v) => v.factuur.boeking + ' op ' + v.factuur.nummer);
  const beslis = (actie) => m.balie.beslis('ZAAK', { id: m.balie.lijst('ZAAK').voorstellen.find((v) => v.status === 'wacht').id, actie }, 'mgr');
  return { m, boeken, factuur, betaling, wacht, beslis, koppel: () => m.finance.koppelen('ZAAK'), zet: (f, betaald) => assert.equal(boeken.factuurBetaald(f.id, 'ZAAK', betaald).ok, true) };
}

test('14. een betaling van voor de factuurdatum hoort niet op het bedrag alleen bij die factuur', async () => {
  /* Een abonnement van honderd euro. De novemberfactuur is met de hand op betaald gezet;
     dat haar betaling al ergens bij hoort, staat dus nergens. */
  const w = kassa();
  w.zet(await w.factuur('2026-11-01'), true);
  w.betaling('B-nov', '2026-11-17T10:00:00Z', 'abonnement');
  const dec = await w.factuur('2026-12-15');
  const r = w.koppel();
  assert.deepEqual([r.gemaakt, r.nietEenduidig, w.wacht()], [0, 1, []]);
  assert.equal(r.waarom, '1 betaling heeft het bedrag van een open factuur, maar is van voor de factuurdatum. Is het een vooruitbetaling, zet de factuur dan zelf op betaald bij Facturen.');

  /* Met het nummer erbij is het wel een vooruitbetaling. */
  w.betaling('B-voor', '2026-12-10T10:00:00Z', 'voor ' + dec.nummer);
  assert.deepEqual([w.koppel().gemaakt, w.wacht()], [1, ['B-voor op ' + dec.nummer]]);

  /* Op de dag zelf en daarna telt het bedrag gewoon, met de dag van hier: 23.30 uur UTC is al morgen. */
  for (const [at, gaat] of [['2026-12-15T08:00:00Z', 1], ['2026-12-14T23:30:00Z', 1], ['2026-12-14T22:30:00Z', 0], ['2026-12-19T10:00:00Z', 1]]) {
    const x = kassa();
    await x.factuur('2026-12-15');
    x.betaling('B', at);
    assert.equal(x.koppel().gemaakt, gaat, at);
  }

  /* Een oude en een nieuwe betaling met hetzelfde bedrag: dat blijft een keuze voor de zaak. */
  const y = kassa();
  await y.factuur('2026-12-15');
  y.betaling('B-oud', '2026-11-17T10:00:00Z');
  y.betaling('B-nieuw', '2026-12-18T10:00:00Z');
  const beide = y.koppel();
  assert.deepEqual([beide.gemaakt, beide.nietEenduidig], [0, 2]);
  assert.match(beide.waarom, /^2 betalingen passen niet eenduidig/);
});

test('15. na "Toch niet betaald" vindt de Matcher de echte betaling, en komt de verkeerde koppeling niet terug', async () => {
  const w = kassa(), f = await w.factuur('2026-12-01');
  w.betaling('B-fout', '2026-12-05T10:00:00Z', 'gordijnen');
  assert.deepEqual([w.koppel().gemaakt, w.wacht()], [1, ['B-fout op ' + f.nummer]]);
  assert.equal(w.beslis('goedkeuren').voorstel.uitgevoerd, true);
  assert.equal(f.betaald, true);
  assert.deepEqual(w.koppel(), { ok: true, gemaakt: 0, nietEenduidig: 0 }, 'zolang de factuur betaald is, hoort die betaling daarbij');

  w.zet(f, false);
  const terug = w.koppel();
  assert.deepEqual([terug.gemaakt, w.wacht()], [0, []], 'over dit paar is al besloten');
  assert.equal(terug.waarom, '1 betaling is overgeslagen: die koppeling is al eens afgewezen of teruggedraaid. Klopt het toch, zet de factuur dan zelf op betaald bij Facturen.');

  w.betaling('B-echt', '2026-12-18T10:00:00Z', 'factuur ' + f.nummer);
  assert.deepEqual([w.koppel().gemaakt, w.wacht()], [1, ['B-echt op ' + f.nummer]]);
  assert.equal(w.beslis('goedkeuren').voorstel.uitgevoerd, true);
  assert.equal(f.betaald, true);

  /* De verkeerde betaling is weer vrij: zij hoort bij de factuur van die gordijnen. */
  const gordijnen = await w.factuur('2026-12-03');
  assert.deepEqual([w.koppel().gemaakt, w.wacht()], [1, ['B-fout op ' + gordijnen.nummer]]);
});

test('16. een afgewezen koppeling komt niet terug, ook niet als de echte betaling geen nummer noemt', async () => {
  const w = kassa(), f = await w.factuur('2026-12-01');
  w.betaling('B-fout', '2026-12-05T10:00:00Z');
  w.koppel();
  w.beslis('afwijzen');
  assert.deepEqual([w.koppel().gemaakt, w.koppel().gemaakt, w.wacht()], [0, 0, []]);
  w.betaling('B-echt', '2026-12-18T10:00:00Z');
  const r = w.koppel();
  assert.deepEqual([r.gemaakt, r.nietEenduidig, w.wacht()], [1, 0, ['B-echt op ' + f.nummer]], 'wat is afgewezen telt niet meer mee als tweede betaling');
  assert.equal(w.koppel().gemaakt, 0, 'een dubbele klik legt er geen tweede bij');

  /* Neemt de balie het voorstel niet aan, dan staat er waarom, en niet dat er niets te koppelen viel. */
  const vol = wereld({ open: [F('a', 'F-1', 50, '2026-12-01')], inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: 'F-1' }] });
  for (let i = 0; i < V.GRENZEN.open; i++) assert.equal(vol.m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Hallo.' }, 'mgr').ok, true);
  assert.deepEqual(vol.m.finance.koppelen('ZAAK'), { ok: true, gemaakt: 0, nietEenduidig: 0, waarom: 'De balie is vol: handel eerst open voorstellen af.' });
});

test('17. zegt de verkoper "Toch niet betaald", dan vervalt de melding van de koper en maant de Chaser weer', async () => {
  for (const afgeboekt of [true, false]) {
    const w = kassa(), f = Object.assign(await w.factuur('2026-11-15', 240, { supplierCode: 'BUUR', naam: 'Buur' }), { vervaldatum: '2026-12-01' });
    const chaser = () => w.m.finance.herinneringen('ZAAK', NU).gemaakt;
    assert.equal(w.boeken.koperMeldtVoldaan(f.id, 'BUUR'), true);
    assert.equal(chaser(), 0, 'eerst kijkt de verkoper');
    if (afgeboekt) w.zet(f, true);
    w.zet(f, false);
    assert.equal(chaser(), 1, afgeboekt ? 'afgeboekt en weer opengezet' : 'nooit afgeboekt');
  }
});

test('18. een factuurnummer telt alleen als heel woord: F-10 is geen F-1', () => {
  const met = (oms) => { const w = wereld({ open: [F('a', 'F-1', 50, '2026-12-01'), F('b', 'F-2', 50, '2026-12-01')], inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms }] });
    return [w.m.finance.koppelen('ZAAK').gemaakt, w.balie().map((v) => v.factuur.nummer)]; };
  for (const oms of ['F-10', 'betaling xf-1', 'F-1/02']) assert.deepEqual(met(oms), [0, []], oms);
  for (const oms of ['F-1', 'betaling f-1, dank', '(F-1)']) assert.deepEqual(met(oms), [1, ['F-1']], oms);
});

test('19. is de betaling intussen weg of gewijzigd, dan past zij niet meer en gaat de afboeking niet door', () => {
  const { nogPassend } = require('../server/kern/marketing/finance-koppelen'), f = F('a', 'F-1', 50, '2026-12-01');
  assert.equal(nogPassend(f, { id: 'B1', centen: 5000 }), true);
  assert.equal(nogPassend(f, { id: 'B1', centen: 4999 }), false);
  assert.equal(nogPassend(f, undefined), false);
  const boekt = [], kern = { zaakKanalen: { financeStand: () => stand, factuurAfboeken: (c, id) => { boekt.push(id); return { ok: true }; } } };
  let stand = { open: [f], inkomend: [{ id: 'B1', at: '2026-12-18T09:00:00Z', centen: 5000, oms: 'F-1' }] };
  const uitgangen = require('../server/routes/supplier/marketing-uitgangen')(kern), v = { id: 'mv', soort: 'afboeking', factuur: { id: 'a', nummer: 'F-1', boeking: 'B1' } };
  const heel = stand;
  for (const inkomend of [[], [{ ...heel.inkomend[0], centen: 4000 }]]) {
    stand = { ...heel, inkomend };
    assert.ok(uitgangen.facturen('ZAAK', v).error);
  }
  assert.deepEqual(boekt, []);
  stand = heel;
  assert.equal(uitgangen.facturen('ZAAK', v).ok, true);
  assert.deepEqual(boekt, ['a']);
});
