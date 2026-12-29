/* WAT EEN AFDELING ZEGT, KLOPT OP HET MOMENT DAT HET DE DEUR UITGAAT.

   Vier kleine modules van de marketingmotor (MARKETING.md par. 1.2 en 6.5), samen
   met de ECHTE lezing van open facturen (server/kern/facturatie/posten.js), want
   een herinnering met een verkeerd bedrag is erger dan geen herinnering:
     1-3. het open bedrag na een deelbetaling, een betaalafspraak, een betwisting en
          een creditnota (server/opzet/kanalentoegang-finance.js);
     4-6. vlak voor het klaarzetten: betaald, deels betaald, teruggedraaid, door Werk OS
          herinnerd, of een klus die verzet of af is (server/kern/marketing/nogwaar.js);
     7-8. de telling van een afdeling noemt per reden wat er bleef liggen
          (server/kern/marketing/telling.js);
     9.   bedragen en dagen in een bericht, geschreven en gelezen (server/kern/marketing/woorden.js).
   Draai: node --test test/marketing-nogwaar.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const ingang = require('../server/opzet/kanalentoegang-finance');
const maak = require('../server/kern/marketing');
const nogWaar = require('../server/kern/marketing/nogwaar');
const telling = require('../server/kern/marketing/telling');
const { euro, dag, bedragenIn, dagenIn } = require('../server/kern/marketing/woorden');
const { vervallen } = require('../server/kern/marketing/finance');
const { datumIn } = require('../server/kern/tijdzone');

const NU = Date.parse('2026-12-22T10:00:00Z');
/* De reden waarom een herinnering of klusbericht niet gaat, of null als het mag. */
const waarom = (weigering) => (weigering ? weigering.error : null);

/* Een factuur zoals de motor hem bewaart, met de echte afwikkeling en betaalafspraak
   eromheen (server/kern/facturatie/afwikkeling.js en betaalregeling.js). */
function boek(id, extra) {
  const f = { id, nummer: 'F-' + id, totaal: 120, betaald: false, verkoper: { code: 'ZAAK', naam: 'Zaak' },
    koper: { codenaam: 'Stille Reiger', naam: 'Echte Naam' }, vervaldatum: '2026-12-01', datum: '2026-11-15', ...extra };
  const deps = { vind: (x) => (x === f.id ? f : null), save: () => {}, crypto, nu: () => '2026-12-20T12:00:00Z', inBundel: () => true };
  const af = require('../server/kern/facturatie/afwikkeling')(deps), regel = require('../server/kern/facturatie/betaalregeling')(deps);
  const doe = (soort, bedragMinor, meer) => {
    const r = af.afwikkelInBundel({ factuurId: id, verkoperCode: 'ZAAK', actor: 'mgr', versie: (f.afwikkelingen || []).length, soort, bedragMinor,
      reden: 'Nagekeken', referentie: crypto.randomUUID(), datum: '2026-12-10', ...meer });
    assert.equal(r.ok, true, JSON.stringify(r));
  };
  const spreek = (termijnen) => {
    const b = { factuurId: id, verkoperCode: 'ZAAK', actor: 'mgr', soort: 'regeling-vastleggen', reden: 'Samen afgesproken', afgesprokenOp: '2026-12-02',
      klantBevestiging: 'Telefonisch akkoord op 2 december', termijnen };
    const p = regel.regelingVoorbeeld(b);
    assert.equal(p.ok, true, JSON.stringify(p));
    assert.equal(regel.regelingInBundel({ ...b, akkoord: true, bronVersie: p.bronVersie }).ok, true);
  };
  return { f, doe, spreek };
}
const stand = (...facturen) => ingang({ db: () => ({ data: { facturen } }) }).financeStand('ZAAK', NU).open;

test('1. na een deelbetaling staat de rest open, en daar gaat de herinnering over', () => {
  const { f, doe } = boek('1');
  doe('ontvangst', 4525);
  const [o] = stand(f);
  assert.deepEqual([o.totaal, o.origineel, o.vervaldatum, o.historie, o.klant], [74.75, 120, '2026-12-01', true, 'Stille Reiger']);
  assert.deepEqual(vervallen(o, '2026-12-22'), { bedrag: 74.75, sinds: '2026-12-01' });
  doe('ontvangst', 7475);
  assert.deepEqual(stand(f), [], 'helemaal betaald is niet meer open');
});

test('2. bij een betaalafspraak telt alleen de termijn die voorbij is; een betwist deel telt niet mee', () => {
  const { f, spreek } = boek('2', { vervaldatum: '2026-12-20' });
  spreek([{ datum: '2026-12-21', bedragMinor: 5000 }, { datum: '2027-01-21', bedragMinor: 7000 }]);
  const [o] = stand(f);
  assert.deepEqual(o.posten, [{ bedrag: 50, vervaldatum: '2026-12-21' }, { bedrag: 70, vervaldatum: '2027-01-21' }]);
  assert.equal(o.totaal, 120);
  assert.equal(vervallen(o, '2026-12-21'), null, 'op de dag zelf is hij nog op tijd');
  assert.deepEqual(vervallen(o, '2026-12-22'), { bedrag: 50, sinds: '2026-12-21' });

  const b = boek('3');
  b.doe('betwisting', 12000);
  const [helemaal] = stand(b.f);
  assert.deepEqual([helemaal.totaal, helemaal.posten], [120, []], 'open, maar niets waar de klant het over eens is');
  assert.equal(vervallen(helemaal, '2026-12-22'), null, 'wie een factuur betwist krijgt geen aanmaning');
});

test('3. geen vordering: een creditnota, een factuur van een ander, een onleesbaar bedrag', () => {
  const van = (extra) => stand(boek('9', extra).f);
  assert.deepEqual(van({ documentSoort: 'creditnota' }), []);
  assert.deepEqual(van({ verkoper: { code: 'ANDER' } }), []);
  assert.deepEqual(van({ betaald: true }), []);
  assert.equal(vervallen({ totaal: 'veel', vervaldatum: '2026-01-01' }, '2026-12-22'), null);
  /* Drie keer een bedrag dat in kommagetallen niet precies past. */
  assert.deepEqual(vervallen({ posten: [0.1, 0.2, 50.1].map((bedrag) => ({ bedrag, vervaldatum: '2026-12-01' })) }, '2026-12-22'), { bedrag: 50.4, sinds: '2026-12-01' });
});

/* De hele weg: de afdeling stelt voor, er gebeurt iets, en dan keurt de manager goed. De
   uitgang is de echte (server/routes/supplier/marketing-uitgangen.js), op een nagemaakt postvak. */
function herinnerd(factuur, tussen) {
  const bron = ingang({ db: () => ({ data: { facturen: [factuur.f] } }) });
  const klaargezet = [], post = [];
  const uitgangen = require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: {
    financeStand: (code) => bron.financeStand(code, NU),
    mailConcept: (code, stuk) => { klaargezet.push(stuk.tekst); post.push([code, stuk.onderwerp, stuk.naar]); return { ok: true, concept: { id: 'c' + post.length } }; }
  } });
  const m = maak({ db: { data: { suppliers: [{ code: 'ZAAK' }] } }, save: () => {}, uitgangen, finance: (code) => bron.financeStand(code, NU) });
  assert.equal(m.finance.herinneringen('ZAAK', NU).gemaakt, 1);
  const v = m.balie.lijst('ZAAK').voorstellen[0];
  if (tussen) tussen(factuur, v);
  return { v, klaargezet, post, m, r: m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr') };
}

test('4. klopt alles nog, dan staat het bericht klaar met het open bedrag erin', () => {
  const factuur = boek('4');
  factuur.doe('ontvangst', 2000);
  const { r, klaargezet } = herinnerd(factuur);
  assert.equal(r.voorstel.uitgangReden, null, JSON.stringify(r));
  assert.match(klaargezet[0], /staat van factuur F-4 nog € 100,00 open, te betalen uiterlijk 1-12-2026\./);
});

test('4b. de herinnering gaat naar de klant van de factuur, en alleen als RTG zeker weet wie dat is', () => {
  const lid = herinnerd(boek('4b', { koper: { key: 'user-9', codenaam: 'Stille Reiger', naam: 'Echte Naam' } }));
  assert.deepEqual(lid.post, [['ZAAK', 'Herinnering: factuur F-4b', 'Stille Reiger']]);
  assert.match(lid.r.voorstel.uitkomst, /; versturen doet u daar$/);
  assert.deepEqual(lid.r.voorstel.verwijzing, { soort: 'concept', id: 'c1' }, 'de kaart weet welk concept het werd');
  const zaak = herinnerd(boek('4c', { koper: { supplierCode: 'HOSHI', codenaam: 'Hoshi', naam: 'Hoshi' } }));
  assert.equal(zaak.post[0][2], 'HOSHI');
  /* Een naam die iemand zelf intypte is geen adres: "Stille Reiger" kan ook een ander zijn. */
  const getypt = herinnerd(boek('4d'));
  assert.equal(getypt.post[0][2], undefined);
  assert.match(getypt.r.voorstel.uitkomst, /; kies daar de klant en verstuur$/);
  assert.equal(/Reiger|Echte Naam/.test(lid.r.voorstel.uitkomst + getypt.r.voorstel.uitkomst), false, 'de uitkomst noemt de klant niet');
});

test('5. betaalt de klant een deel terwijl het voorstel wacht, dan gaat het oude bedrag de deur niet uit', () => {
  const { r, klaargezet, m, v } = herinnerd(boek('5'), (f) => f.doe('ontvangst', 2000));
  assert.match(r.voorstel.uitgangReden, /staat nu € 100,00 vervallen open en niet € 120,00; pas het bedrag in het bericht aan/);
  assert.deepEqual(klaargezet, []);
  assert.deepEqual([r.voorstel.status, r.voorstel.uitgevoerd], ['wacht', false], 'het voorstel blijft liggen met de reden');
  /* De manager past het bedrag aan en keurt opnieuw goed. */
  const na = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', versie: 1, concept: v.concept.replace('€ 120,00', '€ 100,00') }, 'mgr');
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: na.voorstel.versie }, 'mgr').voorstel.uitgangReden, null);
  assert.equal(klaargezet.length, 1);

  const alles = herinnerd(boek('6'), (f) => f.doe('betwisting', 12000));
  assert.match(alles.r.voorstel.uitgangReden, /niets meer vervallen/);
  const werkos = herinnerd(boek('7'), (f, w) => { f.f.herinneringen = [{ datum: datumIn(new Date(w.op)) }]; });
  assert.match(werkos.r.voorstel.uitgangReden, /ging op \d+-\d+-\d{4} al een herinnering uit via Werk OS/);
  assert.deepEqual([...alles.klaargezet, ...werkos.klaargezet], []);
});

test('5b. meldt de koper dat hij heeft voldaan terwijl het voorstel wacht, dan gaat er geen herinnering uit', () => {
  const meld = (id, eerst) => herinnerd(boek(id), (f) => { if (eerst) eerst(f); f.f.koperVoldaanOp = '2026-12-21T23:30:00.000Z'; });
  const { r, klaargezet } = meld('8');
  assert.equal(r.voorstel.uitgangReden, 'de koper meldde op 22-12-2026 dat hij factuur F-8 heeft voldaan; er is niets klaargezet. Kijk na of het geld binnen is en kies bij Facturen Betaald of Toch niet betaald');
  assert.deepEqual([r.voorstel.status, klaargezet], ['wacht', []]);
  const lang = (f) => meld('RTG-2026-0000001', f).r.voorstel.uitgangReden;
  assert.match(lang(), /bij Facturen Betaald of Toch niet betaald$/, 'ook met een lang nummer past de hele zin op de kaart');
  assert.match(lang((f) => f.doe('ontvangst', 2000)), /heeft voldaan; .* en leg dat vast in Werk OS, of kies bij Facturen Toch niet betaald$/);
});

/* Tot 27 december 2026 keek de uitgang alleen of het EERSTE bedrag nog in de tekst stond. Had
   de manager het aangepast, dan ging elk bedrag daarna de deur uit. */
test('5c. betaalt de klant na het aanpassen nog een deel, dan gaat ook dat bedrag de deur niet uit', () => {
  const factuur = boek('9', { totaal: 300 });
  const { r, klaargezet, m, v } = herinnerd(factuur, (f) => f.doe('ontvangst', 10000));
  assert.match(r.voorstel.uitgangReden, /staat nu € 200,00 vervallen open en niet € 300,00; pas het bedrag in het bericht aan$/);
  const keur = (concept) => {
    const na = m.balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', versie: v.versie, concept }, 'mgr');
    return m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: na.voorstel.versie }, 'mgr').voorstel;
  };
  factuur.doe('ontvangst', 10000);
  const twee = keur(v.concept.replace('€ 300,00', '€ 200,00'));
  assert.equal(twee.uitgangReden, 'van factuur F-9 staat nu € 100,00 vervallen open en dat staat niet in het bericht; pas het bedrag in het bericht aan');
  assert.deepEqual([twee.status, klaargezet], ['wacht', []]);
  assert.equal(keur('Goedendag, er staat nog een bedrag open van factuur F-9.').status, 'wacht', 'ook zonder bedrag: de manager leest eerst wat er nu open staat');
  assert.equal(keur('Goedendag, van factuur F-9 staat nog 100 euro open.').uitgevoerd, true);
  assert.equal(klaargezet.length, 1);
});

test('5d. het bedrag mag op elke gewone manier in het bericht staan; een dag of een factuurnummer is geen bedrag', () => {
  const nog = (bedrag) => ({ posten: [{ bedrag, vervaldatum: '2026-12-01' }] }), op = '2026-12-20T10:00:00Z', nu = new Date('2026-12-22T10:00:00Z');
  const reden = (concept, nuOpen, toen = 300) => waarom(nogWaar.herinnering(nog(nuOpen), { op, concept, factuur: { id: 'f', nummer: 'RTG-2026-000100', ...(toen ? { bedrag: toen } : {}) } }, nu));
  for (const t of ['€ 100,00', '€100', '€ 100,-', '100,00 euro', '100 euro', 'EUR 100', '100,-', '€\u00a0100,00', 'van de € 300,00 nog € 100,00']) assert.equal(reden('Open: ' + t + '.', 100), null, t);
  for (const t of ['€ 1.250,50', '€ 1250,50', '1.250,50', 'EUR 1250,50']) assert.equal(reden('Open: ' + t + '.', 1250.5), null, t);
  for (const t of ['€ 1.100,00', '€ 100,50', '100 dagen', 'RTG-2026-000100', '€ 1000', '1-12-2026']) assert.match(String(reden('Open: ' + t + '.', 100)), /^van factuur RTG-2026-000100 staat nu € 100,00 vervallen open en dat staat niet in het bericht/, t);
  assert.equal(reden('Betaalt u in twee keer € 150,00?', 300), null, 'is er niets veranderd, dan is de tekst van de manager');
  /* Een voorstel van voor 22 december 2026 onthield geen bedrag; dan beslist wat er in de tekst staat. */
  assert.match(reden('Open: € 300,00, voor 1-12-2026.', 100, null), /vervallen open en dat staat niet in het bericht/);
  assert.equal(reden('Open: € 100,00.', 100, null), null);
  assert.equal(reden('Zou u factuur RTG-2026-000100 van 1-12-2026 willen betalen?', 100, null), null, 'zonder bedrag in de tekst valt er niets te vergelijken');
});

test('5e. moet de betaalafspraak eerst opnieuw worden beoordeeld, dan gaat er geen herinnering uit', () => {
  const later = [{ datum: '2027-01-15', bedragMinor: 6000 }, { datum: '2027-02-15', bedragMinor: 6000 }];
  const { r, klaargezet } = herinnerd(boek('10'), (f) => { f.spreek(later); f.doe('betwisting', 5000); f.doe('betwisting', 0); });
  assert.equal(r.voorstel.uitgangReden, 'de betaalafspraak over factuur F-10 moet eerst opnieuw worden beoordeeld in Werk OS; er is niets klaargezet');
  assert.deepEqual([r.voorstel.status, klaargezet], ['wacht', []]);
  /* Tegenproef: een afspraak die gewoon loopt heeft nog niets vervallen. */
  assert.match(herinnerd(boek('11'), (f) => f.spreek(later)).r.voorstel.uitgangReden, /niets meer vervallen/);
});

/* Tot 28 december 2026 was het genoeg dat het bedrag van nu ergens in de tekst stond, en werd er niet meer
   gekeken als er weer openstond wat er bij het voorstel openstond. */
test('5f. noemt het bericht ook wat al binnen is, dan leest de manager het na zodra het open bedrag verandert', () => {
  const factuur = boek('12', { totaal: 300 });
  const { klaargezet, m, v } = herinnerd(factuur, (f) => f.doe('ontvangst', 10000));
  const doe = (actie, versie, concept) => m.balie.beslis('ZAAK', { id: v.id, actie, versie, concept }, 'mgr');
  const bericht = (binnen, open) => 'Van factuur F-12 (€ 300,00) ontvingen wij ' + binnen + '; er staat dus nog ' + open + ' open.';
  const twee = doe('aanpassen', v.versie, bericht('€ 100,00', '€ 200,00')).voorstel.versie;
  factuur.doe('ontvangst', 10000);
  const nee = doe('goedkeuren', twee).voorstel;
  assert.equal(nee.uitgangReden, 'van factuur F-12 staat nu € 100,00 vervallen open, en het bericht noemt ook andere bedragen; er is niets klaargezet. Lees het bericht na');
  assert.deepEqual([nee.status, klaargezet], ['wacht', []]);
  assert.equal(doe('goedkeuren', twee).status, 409, 'wie de kaart van daarnet nog open heeft, leest eerst wat er nu openstaat');
  const na = doe('aanpassen', nee.versie, bericht('€ 200,00', '€ 100,00')).voorstel.versie;
  assert.equal(doe('goedkeuren', na).voorstel.uitgevoerd, true, 'dezelfde drie bedragen, en nu wist hij wat er openstaat');
  assert.deepEqual(klaargezet, [bericht('€ 200,00', '€ 100,00')]);
});

test('5g. staat er weer open wat er bij het voorstel openstond, dan gaat het bedrag van ertussen de deur niet uit', () => {
  for (const eerstGeweigerd of [true, false]) {
    const factuur = boek('13', { totaal: 300 }), m = maak({ db: { data: { suppliers: [{ code: 'ZAAK' }] } }, save: () => {}, finance: () => ({ open: stand(factuur.f), inkomend: [] }),
      uitgangen: require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: { financeStand: () => ({ open: stand(factuur.f) }), mailConcept: () => assert.fail('dit bericht had niet klaar mogen staan') } }) });
    m.finance.herinneringen('ZAAK', NU);
    const v = m.balie.lijst('ZAAK').voorstellen[0], doe = (actie, concept) => m.balie.beslis('ZAAK', { id: v.id, actie, versie: v.versie, concept }, 'mgr').voorstel;
    factuur.doe('ontvangst', 10000);
    if (eerstGeweigerd) assert.match(doe('goedkeuren').uitgangReden, /staat nu € 200,00 vervallen open en niet € 300,00/);
    doe('aanpassen', v.concept.replace('€ 300,00', '€ 200,00'));
    factuur.doe('herstel', 10000, { correctieVan: factuur.f.afwikkelingen[0].id });
    assert.equal(doe('goedkeuren').uitgangReden, 'van factuur F-13 staat nu € 300,00 vervallen open en dat staat niet in het bericht; pas het bedrag in het bericht aan');
  }
});

test('5h. is er een andere termijn vervallen, dan staat de oude dag niet meer in het bericht, ook als het bedrag hetzelfde is', () => {
  const na = new Date('2026-12-26T10:00:00Z');
  const termijnen = (id, een, twee) => { const b = boek(id, { totaal: 300, vervaldatum: '2026-12-20' }); b.spreek([{ datum: '2026-12-21', bedragMinor: een }, { datum: '2026-12-25', bedragMinor: twee }]); b.doe('ontvangst', een); return stand(b.f)[0]; };
  const v = (id, bedrag, concept) => ({ op: '2026-12-22T10:00:00Z', concept, factuur: { id, nummer: 'F-' + id, bedrag, sinds: '2026-12-21' } });
  const gelijk = termijnen('14', 15000, 15000), oud = 'Er staat van factuur F-14 nog € 150,00 open, te betalen uiterlijk 21-12-2026.';
  assert.equal(waarom(nogWaar.herinnering(gelijk, v('14', 150, oud), na)), 'van factuur F-14 staat nu € 150,00 vervallen open, te betalen uiterlijk 25-12-2026, en die dag staat niet in het bericht; pas de dag in het bericht aan');
  for (const t of [oud.replace('21-12-2026', '25 december'), 'Er staat van factuur F-14 nog € 150,00 open.']) assert.equal(waarom(nogWaar.herinnering(gelijk, v('14', 150, t), na)), null, t);
  assert.equal(waarom(nogWaar.herinnering(termijnen('15', 10000, 20000), v('15', 100, oud.replace('150,00', '100,00')), na)),
    'van factuur F-15 staat nu € 200,00 vervallen open en niet € 100,00, te betalen uiterlijk 25-12-2026; pas het bedrag en de dag in het bericht aan');
  /* Het voorstel zelf onthoudt die dag. */
  assert.deepEqual(herinnerd(boek('16')).v.factuur, { id: '16', nummer: 'F-16', boeking: null, bedrag: 120, sinds: '2026-12-01' });
});

const klus = (nog, v) => waarom(nogWaar.klus(nog, v));

test('6. een bericht over een klus: verzet, af, of intussen ingepland', () => {
  const v = (wanneer, concept) => ({ klus: { id: 'k', wanneer }, concept });
  const op = 'In onze agenda staat de klus op 8-1-2027.', zonder = 'We nemen contact met u op om een datum af te spreken.';
  assert.equal(klus({ stadium: 'ingepland', wanneer: '2027-01-08' }, v('2027-01-08', op)), null);
  assert.match(klus({ stadium: 'ingepland', wanneer: '2027-01-15' }, v('2027-01-08', op)), /niet meer op 8-1-2027 maar op 15-1-2027/);
  assert.match(klus({ stadium: 'akkoord', wanneer: null }, v('2027-01-08', op)), /niet meer op 8-1-2027 in de agenda/);
  assert.match(klus({ stadium: 'ingepland', wanneer: '2027-01-15' }, v(null, zonder)), /intussen in de agenda op 15-1-2027/);
  assert.equal(klus({ stadium: 'ingepland', wanneer: '2027-01-15' }, v('2027-01-08', 'We zien elkaar op 15-1-2027.')), null, 'de manager zette de nieuwe dag er zelf in');
  assert.equal(klus({ stadium: 'akkoord', wanneer: null }, v(null, zonder)), null);
  for (const nog of [null, { stadium: 'uitgevoerd', wanneer: '2027-01-08' }]) assert.match(klus(nog, v('2027-01-08', op)), /loopt niet meer/);
});

test('6b. verzet de zaak de klus na het aanpassen nog een keer, dan gaat ook die dag de deur niet uit', () => {
  const v = (wanneer, concept) => ({ klus: { id: 'k', wanneer }, concept }), staat = (wanneer) => ({ stadium: wanneer ? 'ingepland' : 'akkoord', wanneer });
  assert.equal(klus(staat('2027-01-22'), v('2027-01-08', 'We zien elkaar op 15-1-2027.')), 'de klus staat intussen in de agenda op 22-1-2027; zet die dag in het bericht');
  assert.equal(klus(staat(null), v('2027-01-08', 'We zien elkaar op 15-1-2027.')), 'de klus staat niet meer in de agenda; haal de dag uit het bericht');
  assert.equal(klus(staat(null), v('2027-01-08', 'We maken een nieuwe afspraak.')), null);
  /* 5-1-2027 staat letterlijk in 15-1-2027, en dat is een andere dag. */
  assert.match(String(klus(staat('2027-01-05'), v('2027-01-08', 'We zien elkaar op 15-1-2027.'))), /intussen in de agenda op 5-1-2027/);
  assert.equal(klus(staat('2027-01-15'), v('2027-01-05', 'We zien elkaar op 15-1-2027.')), null);
});

/* Tot 28 december 2026 kende de uitgang alleen "8-1-2027": met "5 januari" ging de oude dag de deur uit, en
   "08-01-2027" telde niet als de dag van de agenda. */
test('6c. de dag telt op elke gewone manier van schrijven, en een verzette klus vraagt altijd om de dag van nu', () => {
  const v = (concept) => ({ klus: { id: 'k', wanneer: '2027-01-05' }, concept }), nu = { stadium: 'ingepland', wanneer: '2027-01-08' };
  for (const t of ['8-1-2027', '08-01-2027', '08/01/2027', '8.1.2027', '08-01-27', '2027-01-08', '8 januari 2027', 'vrijdag 8 januari', 'vrijdag 8 jan.', 'vrijdag 8-1']) assert.equal(klus(nu, v('We komen op ' + t + ' langs.')), null, t);
  for (const t of ['5 januari 2027', 'dinsdag 5 januari', 'dinsdag 5 jan.', '5-1', '05/01/2027', '05-01-27']) assert.equal(klus(nu, v('We komen op ' + t + '.')), 'de klus staat niet meer op 5-1-2027 maar op 8-1-2027; pas de dag in het bericht aan', t);
  for (const t of ['We komen dinsdag langs.', 'We bellen u over de dag.', 'Het werk duurt 2-3 uur.']) assert.equal(klus(nu, v(t)), 'de klus staat intussen in de agenda op 8-1-2027; zet die dag in het bericht', t);
  for (const t of ['We komen dinsdag langs.', 'We komen op 5 januari; reageert u voor 2 januari?']) assert.equal(klus({ stadium: 'ingepland', wanneer: '2027-01-05' }, v(t)), null, 'niet verzet: ' + t);
});

test('6d. springt de klus terug naar de eerste dag, dan gaat het bericht met de dag van ertussen niet uit', () => {
  const agenda = { id: 'k', klant: 'Rode Vos', omschrijving: 'schilderwerk', stadium: 'ingepland', wanneer: '2027-01-08' }, post = [];
  const uitgangen = require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: { klussen: () => [agenda], mailConcept: (code, stuk) => { post.push(stuk.tekst); return { ok: true, concept: { id: 'c' } }; } } });
  const { balie } = maak({ db: { data: { suppliers: [{ code: 'ZAAK' }] } }, save: () => {}, uitgangen });
  const v = balie.voorstel('ZAAK', { soort: 'kickoff', uitgang: 'klussen', agent: 'kickoff-writer', concept: 'De klus staat op 5-1-2027.' }, 'x', { klus: 'k', klant: 'Rode Vos', omschrijving: 'schilderwerk', wanneer: '2027-01-05' }).voorstel;
  const keur = (concept) => {
    if (concept) balie.beslis('ZAAK', { id: v.id, actie: 'aanpassen', versie: v.versie, concept }, 'mgr');
    return balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', versie: v.versie }, 'mgr').voorstel;
  };
  assert.equal(keur().uitgangReden, 'de klus staat niet meer op 5-1-2027 maar op 8-1-2027; pas de dag in het bericht aan');
  agenda.wanneer = '2027-01-05';
  assert.equal(keur('De klus staat op 8-1-2027.').uitgangReden, 'de klus staat intussen in de agenda op 5-1-2027; zet die dag in het bericht');
  agenda.wanneer = '2027-01-08';
  const oud = v.versie;
  assert.equal(keur('De klus gaat van 5-1-2027 naar 8-1-2027.').uitgangReden, 'de klus staat nu in de agenda op 8-1-2027, en het bericht noemt ook een andere dag; er is niets klaargezet. Lees het bericht na');
  assert.deepEqual([v.versie, post], [oud + 2, []], 'een nieuwe tekst, en een nieuwe dag op de kaart');
  assert.equal(keur().uitgevoerd, true, 'nu wist de manager het');
  assert.deepEqual(post, ['De klus gaat van 5-1-2027 naar 8-1-2027.']);
});

test('7. de telling: gemaakt, en per reden hoeveel er bleef liggen', () => {
  const t = telling();
  assert.deepEqual(t.uit(), { gemaakt: 0, overgeslagen: 0 }, 'zonder overslaan geen reden');
  assert.equal(t.leg(null, () => ({ ok: true })), true);
  let geroepen = 0;
  assert.equal(t.leg('er al een wacht', () => { geroepen++; return { ok: true }; }), false);
  assert.equal(geroepen, 0, 'wat wordt overgeslagen, komt niet op de balie');
  assert.deepEqual(t.uit(), { gemaakt: 1, overgeslagen: 1, waarom: '1 overgeslagen omdat er al een wacht.' });
  t.leg('er al een wacht', () => null);
  t.leg(null, () => ({ error: 'De balie is vol.' }));
  assert.deepEqual(t.uit(), { gemaakt: 1, overgeslagen: 3, waarom: '3 overgeslagen: 2 omdat er al een wacht; 1 omdat de balie hem niet aannam: De balie is vol.' });
});

test('8. de telling: hooguit twintig per keer, en dat staat er dan bij', () => {
  const t = telling();
  let gelegd = 0;
  for (let i = 0; i < 25; i++) t.leg(null, () => { gelegd++; return { ok: true }; });
  assert.equal(gelegd, telling.PER_KEER);
  assert.equal(telling.PER_KEER, 20);
  assert.match(t.uit().waarom, /^5 overgeslagen omdat er hooguit 20 per keer bij komen \(behandel deze en klik dan nog eens\)\.$/);
});

/* Tot 27 december 2026 zei de knop "behandel deze en klik dan nog eens", en bracht hij na
   twintig keer afwijzen dezelfde twintig terug. Nummer 21 kwam nooit aan de beurt. */
test('8b. wat is afgewezen komt achteraan, het langst geleden afgewezene eerst; er valt niets af', () => {
  const rij = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })), v = (id, status = 'afgewezen') => ({ status, factuur: { id } });
  const volgorde = (...voorstellen) => telling.nieuwEerst(rij, voorstellen, (x) => x.factuur && x.factuur.id).map((x) => x.id).join('');
  assert.equal(volgorde(), 'abcde');
  /* De balie geeft de nieuwste eerst: d is het laatst afgewezen, a het langst geleden. */
  assert.equal(volgorde(v('d'), v('b'), v('a')), 'ceabd');
  assert.equal(volgorde(v('a'), v('b'), v('a')), 'cdeba', 'twee keer afgewezen: de laatste keer telt');
  assert.equal(volgorde(v('a', 'goedgekeurd'), v('b', 'wacht'), {}, { status: 'afgewezen' }), 'abcde', 'alleen afwijzen verandert de volgorde');
  assert.equal(volgorde(v('a', 'goedgekeurd'), v('a')), 'abcde', 'wat na een afwijzing alsnog is goedgekeurd, staat weer op zijn plaats');
  assert.deepEqual(rij.map((x) => x.id).join(''), 'abcde', 'de lijst van de afdeling zelf blijft zoals zij was');
});

test('9. bedragen en dagen zoals een klant ze leest', () => {
  assert.deepEqual([1234567.5, 0.1 + 0.2, 1000, -12.5, 0, 'x'].map(euro), ['€ 1.234.567,50', '€ 0,30', '€ 1.000,00', '-€ 12,50', '€ 0,00', '€ 0,00']);
  assert.deepEqual(['2027-01-05', '2026-12-22T09:00:00Z', '', null, '5-1-2027'].map(dag), ['5-1-2027', '22-12-2026', '', '', '']);
});

test('9b. en zoals een manager ze schrijft: elk bedrag met euro of centen, elke dag met een maand', () => {
  for (const t of ['€ 1.200,00', '€1200', '€ 1.200,-', '€ 1 200,00', '€\u00a01\u202f200', '€. 1200', '€: 1200', '€ 1,200.00', '1,200.00', '1.200,00', 'EUR 1.200', '1200€', '1200,00 €', "1200 euro's", '1.200,- euro', 'nog 1200 open', 'nog 1.200 te betalen']) assert.deepEqual(bedragenIn('Er staat ' + t + '.'), [120000], t);
  for (const t of ['nog 14 dagen', '1200 stuks', 'RTG-2026-001200', '1-12-2026', '12.00 uur', '1200']) assert.deepEqual(bedragenIn('Er staat ' + t + '.'), [], t);
  assert.deepEqual(bedragenIn('Van € 300,00 is 100 euro binnen. 5 dagen geleden stond er 200,00 €. 5 dagen later niet.'), [30000, 10000, 20000]);
  assert.deepEqual(dagenIn('Van 5 en 6 januari naar 12-1, of 13/1/27; 2-3 uur werk, bel 06-12-34-56-78 voor 1/2 dag.', '2027-01-08'), ['2027-01-05', '2027-01-06', '2027-01-12', '2027-01-13']);
  assert.deepEqual([dagenIn('28 december', '2027-01-05'), dagenIn('op 5-1', '2026-12-30'), dagenIn('31 dec 2025', '2027-01-05'), dagenIn('dinsdag, 32-1-2027, 5 maaltijden', '2027-01-05')], [['2026-12-28'], ['2027-01-05'], ['2025-12-31'], []]);
});
