/* WAT EEN AFDELING ZEGT, KLOPT OP HET MOMENT DAT HET DE DEUR UITGAAT.

   Vier kleine modules van de marketingmotor (MARKETING.md par. 1.2 en 6.5), samen
   met de ECHTE lezing van open facturen (server/kern/facturatie/posten.js), want
   een herinnering met een verkeerd bedrag is erger dan geen herinnering:
     1-3. het open bedrag na een deelbetaling, een betaalafspraak, een betwisting en
          een creditnota (server/opzet/kanalentoegang-finance.js);
     4-6. vlak voor het klaarzetten: betaald, deels betaald, door Werk OS herinnerd,
          of een klus die verzet of af is (server/kern/marketing/nogwaar.js);
     7-8. de telling van een afdeling noemt per reden wat er bleef liggen
          (server/kern/marketing/telling.js);
     9.   bedragen en dagen in een bericht (server/kern/marketing/woorden.js).
   Draai: node --test test/marketing-nogwaar.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const ingang = require('../server/opzet/kanalentoegang-finance');
const maak = require('../server/kern/marketing');
const nogWaar = require('../server/kern/marketing/nogwaar');
const telling = require('../server/kern/marketing/telling');
const { euro, dag } = require('../server/kern/marketing/woorden');
const { vervallen } = require('../server/kern/marketing/finance');

const NU = Date.parse('2026-12-22T10:00:00Z');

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
  const werkos = herinnerd(boek('7'), (f, w) => { f.f.herinneringen = [{ datum: String(w.op).slice(0, 10) }]; });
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
  const reden = (concept, nuOpen, toen = 300) => nogWaar.herinnering(nog(nuOpen), { op, concept, factuur: { id: 'f', nummer: 'RTG-2026-000100', ...(toen ? { bedrag: toen } : {}) } }, nu);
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

test('6. een bericht over een klus: verzet, af, of intussen ingepland', () => {
  const v = (wanneer, concept) => ({ klus: { id: 'k', wanneer }, concept });
  const op = 'In onze agenda staat de klus op 8-1-2027.', zonder = 'We nemen contact met u op om een datum af te spreken.';
  assert.equal(nogWaar.klus({ stadium: 'ingepland', wanneer: '2027-01-08' }, v('2027-01-08', op)), null);
  assert.match(nogWaar.klus({ stadium: 'ingepland', wanneer: '2027-01-15' }, v('2027-01-08', op)), /niet meer op 8-1-2027 maar op 15-1-2027/);
  assert.match(nogWaar.klus({ stadium: 'akkoord', wanneer: null }, v('2027-01-08', op)), /niet meer op 8-1-2027 in de agenda/);
  assert.match(nogWaar.klus({ stadium: 'ingepland', wanneer: '2027-01-15' }, v(null, zonder)), /intussen in de agenda op 15-1-2027/);
  assert.equal(nogWaar.klus({ stadium: 'ingepland', wanneer: '2027-01-15' }, v('2027-01-08', 'We zien elkaar op 15-1-2027.')), null, 'de manager zette de nieuwe dag er zelf in');
  assert.equal(nogWaar.klus({ stadium: 'akkoord', wanneer: null }, v(null, zonder)), null);
  for (const nog of [null, { stadium: 'uitgevoerd', wanneer: '2027-01-08' }]) assert.match(nogWaar.klus(nog, v('2027-01-08', op)), /loopt niet meer/);
});

test('6b. verzet de zaak de klus na het aanpassen nog een keer, dan gaat ook die dag de deur niet uit', () => {
  const v = (wanneer, concept) => ({ klus: { id: 'k', wanneer }, concept }), staat = (wanneer) => ({ stadium: wanneer ? 'ingepland' : 'akkoord', wanneer });
  assert.equal(nogWaar.klus(staat('2027-01-22'), v('2027-01-08', 'We zien elkaar op 15-1-2027.')), 'de klus staat intussen in de agenda op 22-1-2027; zet die dag in het bericht');
  assert.equal(nogWaar.klus(staat(null), v('2027-01-08', 'We zien elkaar op 15-1-2027.')), 'de klus staat niet meer in de agenda; haal de dag uit het bericht');
  assert.equal(nogWaar.klus(staat(null), v('2027-01-08', 'We maken een nieuwe afspraak.')), null);
  /* 5-1-2027 staat letterlijk in 15-1-2027, en dat is een andere dag. */
  assert.match(String(nogWaar.klus(staat('2027-01-05'), v('2027-01-08', 'We zien elkaar op 15-1-2027.'))), /intussen in de agenda op 5-1-2027/);
  assert.equal(nogWaar.klus(staat('2027-01-15'), v('2027-01-05', 'We zien elkaar op 15-1-2027.')), null);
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
