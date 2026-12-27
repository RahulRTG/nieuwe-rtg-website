/* DE LIJST MET GEVOLGEN ZELF (kern/luchthaven/gevolgen.js, reislagen.js).
   test/reis-gevolgen-grenzen.test.js bewijst wat er met een onderdeel gebeurt;
   hier staat welke onderdelen in de lijst horen, en wat RTG ermee doet:
   - tot de laatste dag van de reis, en een dag langer niet;
   - een vervanger die past gaat vanzelf mee als hij niet duurder is;
   - een tafel vlak voor uw vertrek is geen vervanger;
   - een bron die stukgaat heet zo, en de rest staat er gewoon;
   - elke gekozen vervanger heeft zijn eigen antwoord.
   Alles eromheen is namaak. Draai los: node --test test/reis-gevolgen-lijst.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const melding = require('./lib/meldingstub');

const D = n => '2099-03-' + String(n).padStart(2, '0');
const reis = (id, d, meer) => Object.assign({ id, datum: D(d), tijd: '10:00', landt: D(d), slaapt: D(d), vertrekAt: D(d) + 'T09:00:00.000Z', aankomstAt: D(d) + 'T11:00:00.000Z', uitStad: 'Ibiza', inStad: 'Porto', overnacht: [] }, meer);
const terug = (id, d, meer) => reis(id, d, Object.assign({ uitStad: 'Porto', inStad: 'Ibiza' }, meer));
const kamer = (id, a, b, meer) => Object.assign({ soort: 'verblijf', titel: 'Kamer ' + id, van: D(a), tot: b && D(b), kenmerk: id, bestemming: 'Porto', personen: 2, link: '/apps/hotels.html' }, meer);
const tafel = (id, d, tijd, meer) => Object.assign({ soort: 'reservering', titel: 'Tafel ' + id, van: D(d), tijd, kenmerk: id, zone: 'UTC', personen: 2, link: '/apps/foodcourt.html' }, meer);
/* `opties` geeft per soort de vervangers; `log` houdt bij wat er gevraagd is. */
function wereld(lagen, meer = {}) {
  const log = [], stuk = naam => { throw new Error(naam); };
  const herstel = soort => ({ opties: (key, id, van, tot) => { log.push([soort, key, id, van, tot]); const o = (meer.opties || {})[soort]; return typeof o === 'function' ? o(id) : o || []; }, eerder: (key, id) => (meer.eerder || {})[id] || null,
    vervangen: id => (meer.vervangen || []).includes(id), vraag: (s, k) => { log.push(['vraag', k]); if (k.keuze === 'stuk') stuk('uitval'); return (meer.antwoord || {})[k.keuze] || { ok: true, titel: 'Nieuw ' + k.keuze }; } });
  const h = { verblijf: herstel('verblijf'), reservering: herstel('reservering') };
  const uit = require('../server/kern/luchthaven/gevolgen')({ L: () => ({ vluchten: [] }), lagenVan: () => Object.fromEntries(Object.entries(lagen).map(([k, v]) => [k, typeof v === 'function' ? v : () => v])),
    vervoerVan: () => (meer.vervoer === null ? stuk('vervoer') : { heelGevolg: (key, id, v, n) => { log.push(['vervoer', key, id, v && v.id, n]); return meer.vervoer || { regels: [], bijkomend: 0 }; } }), herstelVan: soort => h[soort] || null, polisVan: () => ({ voorReis: () => null }) });
  const doe = w => uit.gevolgen('lid', Object.assign({ orderId: 'or1', versie: 1, boekingen: ['b1'], oud: reis('v1', 10), nieuw: reis('v2', 12) }, w));
  const rest = w => doe(w).regels.filter(r => r.soort !== 'verzekering');
  return { uit, log, doe, rest, wie: w => rest(w).map(r => r.titel).sort(), stand: w => rest(w).map(r => r.titel + ' ' + r.uitkomst) };
}

test('welke onderdelen bij de reis horen: tot en met de laatste dag, en de nacht ervoor', () => {
  /* zonder terugreis: veertien dagen na de laatste landing (12 maart) */
  const lijst = [kamer('voor', 8, 9), kamer('teVroeg', 7, 8), kamer('laatste', 26, 28), kamer('teLaat', 27, 28), tafel('dagVoor', 9, '20:00'), tafel('eerste', 10, '20:00'), tafel('eind', 26, '20:00'), tafel('na', 27, '20:00'), tafel('b1', 11, '20:00'), { soort: 'agenda', titel: 'Zonder dag', van: null }, kamer('open', 11, null), kamer('gisteren', 9, null)];
  assert.deepEqual(wereld({ alles: lijst }).wie(), ['Kamer gisteren', 'Kamer laatste', 'Kamer open', 'Kamer voor', 'Tafel eerste', 'Tafel eind']);
  assert.deepEqual(wereld({ alles: lijst }).wie({ oud: reis('v1', 12), nieuw: reis('v2', 10) }), ['Kamer gisteren', 'Kamer laatste', 'Kamer open', 'Kamer voor', 'Tafel eerste', 'Tafel eind'], 'eerder of later weg maakt voor de rand niets uit');
  /* met een terugreis: tot en met de dag dat die landt */
  assert.deepEqual(wereld({ alles: [tafel('a', 16, '20:00'), tafel('b', 17, '20:00'), kamer('c', 16, 18), kamer('d', 17, 18)] }).wie({ retour: terug('t1', 15, { landt: D(16) }) }), ['Kamer c', 'Tafel a']);
  assert.deepEqual(wereld({ alles: [tafel('a', 19, '08:00'), tafel('b', 20, '08:00')] }).wie({ terug: true, oud: terug('t1', 15), nieuw: terug('t2', 18, { landt: D(19) }) }), ['Tafel a']);
  /* zonder landingsdag telt de dag van vertrek, en vervalt de reis dan telt de oude */
  assert.deepEqual(wereld({ alles: [tafel('a', 24, '20:00'), tafel('b', 25, '20:00')] }).wie({ nieuw: null, oud: reis('v1', 10, { landt: null, slaapt: null, aankomstAt: null }) }), ['Tafel a']);
});
test('een bron die stukgaat of niet compleet is heet zo, en de rest staat er gewoon', () => {
  const half = Object.assign([tafel('t', 12, '20:00')], { onvolledig: true }), w = wereld({ stuk: () => { throw new Error('x'); }, half, heel: [kamer('k', 12, 14)] }), r = w.doe();
  assert.deepEqual(r.stil, ['stuk', 'half']); assert.deepEqual(w.wie(), ['Kamer k', 'Tafel t']); assert.deepEqual(wereld({}, { vervoer: null }).doe(), { regels: r.regels.filter(x => x.soort === 'verzekering'), bijkomend: 0, stil: ['vervoer'] });
  const kosten = wereld({}, { vervoer: { regels: [{ soort: 'rit', uitkomst: 'gaat-mee' }], bijkomend: 750 } }); assert.equal(kosten.doe().bijkomend, 750); assert.deepEqual(kosten.log[0], ['vervoer', 'lid', 'or1', 'v2', undefined]);
  assert.deepEqual(kosten.rest({ terug: true, oud: terug('t1', 14), nieuw: terug('t2', 15) }), [], 'op de terugreis hangt geen vervoer'); assert.equal(kosten.log.length, 1);
});
test('de verzekering staat erbij als de reis verandert, en niet als u dezelfde vlucht houdt', () => {
  const er = w => wereld({}).doe(w).regels.map(r => r.soort); assert.deepEqual([er(), er({ nieuw: null }), er({ nieuw: reis('v1', 10) })], [['verzekering'], ['verzekering'], []]);
});
test('de volgorde: eerst wat u zelf moet doen, dan de keuzes, dan wat meegaat', () => {
  const lijst = [kamer('klopt', 20, 22, { bestemming: 'Rome' }), tafel('kijk', 12, null), kamer('duur', 10, 13), tafel('mee', 10, '20:00'), { soort: 'event', titel: 'Feest', van: D(12), tijd: '09:30', zone: 'UTC' }];
  const w = wereld({ lijst }, { opties: { verblijf: [{ keuze: 'X', titel: 'X', van: D(12), tot: D(15), totaal: 200, was: 100 }], reservering: [{ keuze: 'T', titel: 'T', van: D(12), tijd: '20:00', totaal: null, was: null }] } });
  assert.deepEqual(w.stand(), ['Feest zelf', 'Kamer duur keuze', 'Tafel mee gaat-mee', 'Tafel kijk nakijken', 'Kamer klopt klopt']); const kijk = w.rest().find(r => r.titel === 'Feest'); assert.deepEqual([kijk.tot, kijk.tijd, kijk.link], [null, '09:30', undefined]); assert.equal(w.rest().find(r => r.titel === 'Kamer duur').tijd, null);
  assert.ok(!w.rest().some(r => 'wens' in r), 'de zoekvraag van binnen gaat niet mee naar buiten');
});
test('een vervanger: niet duurder gaat vanzelf mee, duurder kiest u, en hij moet zelf ook passen', () => {
  const optie = m => Object.assign({ keuze: 'X:r', titel: 'Huis X', van: D(12), tot: D(15), totaal: 100, was: 100 }, m), een = o => wereld({ lijst: [kamer('k', 10, 13)] }, { opties: { verblijf: [].concat(o) } }), rij = o => een(o).rest()[0];
  const r = rij(optie()); assert.equal(r.uitkomst, 'gaat-mee'); assert.deepEqual(r.vervang, { soort: 'verblijf', kenmerk: 'k', keuze: 'X:r', titel: 'Huis X', van: D(12), tot: D(15), tijd: null, totaal: 100, was: 100 }); assert.match(r.uitleg, /^RTG vraagt dit voor u aan/);
  assert.equal(rij(optie({ totaal: 101 })).uitkomst, 'keuze'); assert.equal(rij([]).uitkomst, 'zelf'); assert.equal(rij([]).vervang, undefined);
  assert.equal(rij([optie({ keuze: 'fout', van: D(10), tot: D(12) }), optie()]).vervang.keuze, 'X:r', 'een kamer die er dan nog niet is, slaat RTG over'); assert.equal(rij(optie({ van: D(10), tot: D(12) })).uitkomst, 'zelf');
  const w = een(optie()); w.rest(); assert.deepEqual(w.log.find(x => x[0] === 'verblijf'), ['verblijf', 'lid', 'k', D(12), D(15)]);
  /* geen gevolg, geen zoektocht; en vervalt de reis, dan zoekt RTG niets */
  const past = wereld({ lijst: [kamer('k', 12, 14)] }, { opties: { verblijf: [optie()] } }); assert.deepEqual(past.stand(), ['Kamer k klopt']); assert.ok(!past.log.some(x => x[0] === 'verblijf')); const weg = een(optie()); assert.deepEqual(weg.rest({ nieuw: null }).map(x => [x.uitkomst, x.vervang]), [['zelf', undefined]]);
});
test('een tafel met terugreis: tot twee uur voor uw vertrek is het geen vervanger meer', () => {
  /* de terugreis gaat op 14 maart om 09:00; twee uur ervoor is 07:00 */
  const zoek = (van, tijd, w) => wereld({ lijst: [tafel('t', 10, '20:00')] }, { opties: { reservering: [{ keuze: 'T', titel: 'T', van: D(van), tijd, totaal: null, was: null }] } }).rest(Object.assign({ retour: terug('t1', 14) }, w))[0].uitkomst;
  assert.deepEqual([zoek(14, '06:59'), zoek(14, '07:00'), zoek(14, '08:30'), zoek(13, '20:00'), zoek(15, '20:00')], ['gaat-mee', 'zelf', 'zelf', 'gaat-mee', 'zelf']); assert.equal(zoek(15, '20:00', { retour: null }), 'gaat-mee', 'zonder terugreis is er geen grens');
  const k = wereld({ lijst: [kamer('k', 10, 14)] }, { opties: { verblijf: [{ keuze: 'X', titel: 'X', van: D(12), tot: D(14), totaal: 1, was: 1 }] } }); assert.equal(k.rest({ retour: terug('t1', 14) })[0].uitkomst, 'gaat-mee', 'een kamer heeft geen uur'); assert.deepEqual(k.log.find(x => x[0] === 'verblijf').slice(3), [D(12), D(14)], 'het eind ligt vast door de terugreis');
});
test('begint uw volgende kamer op de dag dat deze eindigt, dan ligt dat eind vast', () => {
  const zoek = lijst => { const w = wereld({ lijst }); w.rest(); return w.log.filter(x => x[0] === 'verblijf' && x[2] === 'a').map(x => x.slice(3)); };
  assert.deepEqual(zoek([kamer('a', 10, 14), kamer('b', 14, 18)]), [[D(12), D(14)]]); assert.deepEqual(zoek([kamer('a', 10, 14), kamer('b', 15, 18)]), [[D(12), D(16)]]); assert.deepEqual(zoek([kamer('a', 10, 14), tafel('t', 14, '20:00')]), [[D(12), D(16)]], 'een tafel op die dag niet');
  assert.deepEqual(zoek([kamer('a', 10, 14)]), [[D(12), D(16)]]); assert.deepEqual(zoek([kamer('a', 10, 14), kamer('b', 14, 18), kamer('c', 20, 21)]), [[D(12), D(14)]]);
});
test('is een kamer voorbij voordat u aankomt, dan vraagt RTG er geen naast een latere kamer', () => {
  const zoek = (lijst, van, naar, meer) => { const w = wereld({ lijst }, meer); w.rest({ oud: reis('v1', van), nieuw: reis('v2', naar) }); return w.log.filter(x => x[0] === 'verblijf').map(x => [x[2], ...x.slice(3).map(d => Number(d.slice(8)))]); };
  /* de vlucht ging van 8 naar 10 en gaat nu naar 11; voor kamer b loopt al een aanvraag */
  assert.deepEqual(zoek([kamer('a', 8, 9), kamer('b', 9, 14), kamer('b2', 10, 15)], 10, 11, { vervangen: ['b'] }), [['b2', 11, 16]], 'alleen de lopende aanvraag schuift');
  assert.deepEqual([zoek([kamer('a', 8, 9), kamer('b2', 10, 15)], 10, 11), zoek([kamer('a', 8, 9), kamer('b2', 12, 17)], 12, 10)], [[['b2', 11, 16]], [['b2', 10, 15]]], 'ook als het huis al ja zei, of als u weer eerder gaat');
  assert.deepEqual([zoek([kamer('a', 8, 9), kamer('b', 10, 14)], 8, 10), zoek([kamer('a', 8, 9), kamer('b', 10, 11)], 8, 12)], [[], [['b', 12, 13]]], 'met een gat ertussen ook niet');
  /* heeft u dan nog geen kamer, of staat hij er juist naast, dan zoekt RTG wel */
  assert.deepEqual([zoek([kamer('a', 8, 9), kamer('b', 12, 14)], 8, 10), zoek([kamer('a', 10, 12), kamer('b', 10, 14)], 10, 12)], [[['a', 10, 11]], [['a', 12, 14], ['b', 12, 16]]]);
});
test('boekte u de extra nachten zelf al bij, dan is er geen gevolg; en een kamer dekt er maar een', () => {
  const eerder = { oud: reis('v1', 10), nieuw: reis('v2', 8) }, later = { terug: true, oud: terug('t1', 14), nieuw: terug('t2', 16) }, stand = (w, ...lijst) => wereld({ lijst }).stand(w).sort();
  const erbij = (id, meer) => kamer(id, 8, 10, meer), erna = (id, meer) => kamer(id, 14, 16, meer);
  assert.deepEqual(stand(eerder, kamer('a', 10, 13), erbij('x')), ['Kamer a klopt', 'Kamer x klopt']); assert.deepEqual(stand(eerder, kamer('a', 10, 13)), ['Kamer a zelf']);
  assert.equal(stand(eerder, kamer('a', 10, 13), erbij('x', { bestemming: 'Lyon' }))[0], 'Kamer a zelf', 'een kamer in een andere stad telt niet'); assert.deepEqual(stand(eerder, kamer('a', 10, 13), kamer('x', 8, 9)), ['Kamer a zelf', 'Kamer x klopt'], 'en hij moet aansluiten');
  /* twee kamers en een bijgeboekt: de helft van het gezelschap heeft nog geen bed */
  assert.deepEqual(stand(eerder, kamer('a', 10, 13), kamer('b', 10, 13), erbij('x')), ['Kamer a klopt', 'Kamer b zelf', 'Kamer x klopt']); assert.deepEqual(stand(eerder, kamer('a', 10, 13), kamer('b', 10, 13), erbij('x', { titel: 'Kamer b' })), ['Kamer a zelf', 'Kamer b klopt', 'Kamer b klopt'], 'dezelfde kamer gaat voor');
  assert.deepEqual(stand(eerder, kamer('a', 10, 13), kamer('b', 10, 13), erbij('x'), erbij('y')).filter(x => /zelf/.test(x)), []);
  /* past iedereen in de bijgeboekte kamer, dan dekt die er meer; weten we niet voor hoeveel hij is, dan een */
  const samen = (n, vol = 2) => stand(eerder, kamer('a', 10, 13, { personen: vol }), kamer('b', 10, 13, { personen: vol }), erbij('x', { personen: n })).filter(x => /zelf/.test(x));
  assert.deepEqual([samen(4), samen(3), samen(null), samen(9, null)], [[], ['Kamer b zelf'], ['Kamer b zelf'], ['Kamer b zelf']]);
  assert.deepEqual(stand(eerder, kamer('a', 10, 13), kamer('b', 10, 13), kamer('c', 10, 13), erbij('x', { personen: 4 })), ['Kamer a klopt', 'Kamer b klopt', 'Kamer c zelf', 'Kamer x klopt'], 'zes mensen, en er is plaats voor vier');
  /* de terugreis andersom: de kamer erna */
  assert.deepEqual(stand(later, kamer('a', 10, 14), erna('x')), ['Kamer a klopt', 'Kamer x klopt']); assert.deepEqual(stand(later, kamer('a', 10, 14), kamer('b', 10, 14), erna('x')), ['Kamer a klopt', 'Kamer b zelf', 'Kamer x klopt']); assert.deepEqual(stand(later, kamer('a', 10, 14), kamer('b', 10, 14), erna('x', { titel: 'Kamer b' })), ['Kamer a zelf', 'Kamer b klopt', 'Kamer b klopt']);
});
test('een bijgeboekte kamer waar niet iedereen in past dekt de grote kamer niet; twee samen wel', () => {
  const eerder = { oud: reis('v1', 10), nieuw: reis('v2', 8) }, later = { terug: true, oud: terug('t1', 14), nieuw: terug('t2', 16) };
  const zelf = (w, ...lijst) => wereld({ lijst }).stand(w).filter(x => /zelf/.test(x)), p = (id, a, b, personen) => kamer(id, a, b, { personen });
  assert.deepEqual([zelf(eerder, p('a', 10, 13, 4), p('x', 8, 10, 2)), zelf(later, p('a', 10, 14, 4), p('x', 14, 16, 2))], [['Kamer a zelf'], ['Kamer a zelf']], 'twee van de vier hebben geen bed');
  assert.deepEqual([zelf(eerder, p('a', 10, 13, 4), p('x', 8, 10, 2), p('y', 8, 10, 2)), zelf(later, p('a', 10, 14, 4), p('x', 14, 16, 2), p('y', 14, 16, 3))], [[], []], 'samen hebben ze bedden genoeg');
  assert.deepEqual([zelf(eerder, p('a', 10, 13, 4), p('b', 10, 13, 2), p('x', 8, 10, 2)), zelf(eerder, p('a', 10, 13, 4), p('b', 10, 13, 2), p('x', 8, 10, 6)), zelf(eerder, p('a', 10, 13, 4), p('b', 10, 13, 2), p('x', 8, 10, 3), p('y', 8, 10, 2))], [['Kamer a zelf'], [], ['Kamer b zelf']], 'elk bed telt een keer');
});
test('twee kamers krijgen nooit dezelfde vervanger voor dezelfde nacht', () => {
  const huis = (keuze, van, tot) => ({ keuze, titel: keuze, van: D(van), tot: D(tot), totaal: 1, was: 1 }), kies = (lijst, verblijf) => wereld({ lijst }, { opties: { verblijf } }).rest().map(r => [r.titel, r.uitkomst, r.vervang ? r.vervang.keuze + ' ' + Number(r.vervang.van.slice(8)) : null]).sort();
  const twee = [kamer('a', 10, 13), kamer('b', 10, 13)];
  assert.deepEqual(kies(twee, [huis('X', 12, 15)]), [['Kamer a', 'gaat-mee', 'X 12'], ['Kamer b', 'zelf', null]]); assert.deepEqual(kies(twee, [huis('X', 12, 15), huis('Y', 12, 15)]), [['Kamer a', 'gaat-mee', 'X 12'], ['Kamer b', 'gaat-mee', 'Y 12']]);
  assert.deepEqual(kies([kamer('voor', 9, 10, { bestemming: 'Ibiza' }), kamer('a', 10, 13)], [huis('X', 9, 12), huis('X', 12, 15)]), [['Kamer a', 'gaat-mee', 'X 12'], ['Kamer voor', 'gaat-mee', 'X 9']], 'na elkaar in dezelfde kamer kan wel');
});
test('kan een kamer zijn eigen kamer houden, dan krijgt een ander die niet, in welke volgorde u ook boekte', () => {
  /* de suite is op de nieuwe dagen vrij en de gewone kamer niet; een ander huis heeft er nog twee */
  const o = (keuze, rang, totaal, was) => ({ keuze, titel: keuze, van: D(12), tot: D(15), totaal, was, rang }), opties = { verblijf: id => (id === 'suite' ? [o('A:s', 0, 480, 480), o('B:r', 2, 330, 480), o('B:s', 2, 510, 480)] : [o('A:s', 1, 480, 300), o('B:r', 2, 330, 300), o('B:s', 2, 510, 300)]) };
  const kies = lijst => Object.fromEntries(wereld({ lijst }, { opties }).rest().map(r => [r.titel, r.uitkomst + ' ' + r.vervang.keuze])), a = kamer('suite', 10, 13), b = kamer('gewoon', 10, 13), goed = { 'Kamer suite': 'gaat-mee A:s', 'Kamer gewoon': 'keuze B:r' };
  assert.deepEqual([kies([a, b]), kies([b, a])], [goed, goed]);
});
test('een tafel waar u dan niet kunt zijn, is geen vervanger, ook niet als het uw eerste was', () => {
  const T = (van, tijd) => ({ keuze: 'T', titel: 'T', van: D(van), tijd, totaal: null, was: null }), daar = { bestemming: 'Porto' }, zoek = (van, tijd) => wereld({ lijst: [tafel('t', 10, '20:00', daar)] }, { opties: { reservering: [T(van, tijd)] } }).stand()[0];
  assert.deepEqual([zoek(11, '20:00'), zoek(12, '10:00'), zoek(12, '11:00')], ['Tafel t zelf', 'Tafel t zelf', 'Tafel t gaat-mee'], 'u landt op de twaalfde om elf uur');
  /* de eerste tafel was op de tiende om twaalf uur; nu landt u die dag pas om vier uur */
  const terugOp = land => wereld({ lijst: [tafel('t', 12, '12:00', daar)] }, { eerder: { t: T(10, '12:00') } }).stand({ oud: reis('v2', 12), nieuw: reis('v3', 10, { aankomstAt: D(10) + 'T' + land + ':00.000Z' }) });
  assert.deepEqual([terugOp('11:00'), terugOp('16:00')], [['Tafel t gaat-mee'], ['Tafel t klopt']], 'dan blijft de tafel van nu staan');
});
test('de vervanger telt op zijn eigen tijd, ook als de zaak voor de oude tafel een andere tijd voorstelde', () => {
  /* een tafel onderweg, in een andere stad: gevraagd om tien uur, de zaak stelt een uur voor; op de twaalfde vliegt u van negen tot elf */
  const zoek = tijd => wereld({ lijst: [tafel('t', 10, '13:00', { bestemming: 'Braga' })] }, { opties: { reservering: [{ keuze: 'T', titel: 'T', van: D(12), tijd, totaal: null, was: null }] } }).stand()[0];
  assert.deepEqual([zoek('10:00'), zoek('13:00')], ['Tafel t zelf', 'Tafel t gaat-mee'], 'niet tijdens uw vlucht');
});
test('loopt er al een aanvraag, dan staat die in de lijst; past de oude weer, dan gaat de aanvraag weg', () => {
  const oud = { keuze: 'A:r', titel: 'Huis A', van: D(10), tot: D(13), totaal: 100, was: 90 }, w = wereld({ lijst: [kamer('oud', 10, 13), kamer('nieuw', 12, 15)] }, { vervangen: ['oud'], eerder: { nieuw: oud } });
  const r = w.rest({ oud: reis('v2', 12), nieuw: reis('v1', 10) }); assert.deepEqual(r.map(x => [x.titel, x.uitkomst, x.vervang.keuze]), [['Kamer nieuw', 'gaat-mee', 'A:r']]); assert.match(r[0].uitleg, /RTG trekt deze aanvraag in/); assert.deepEqual(w.wie({ nieuw: null }), ['Kamer nieuw', 'Kamer oud'], 'vervalt de reis, dan staan ze er allebei');
  assert.equal(w.rest({ oud: reis('v2', 12), nieuw: reis('v3', 9) })[0].uitkomst, 'zelf', 'een andere dag: dan past de oude niet');
  /* een tafel zoekt dezelfde dag van de reis, ook als hij niet botst; op de terugreis verschuift hij nooit */
  const eerder = { t: { keuze: 'T1', titel: 'T1', van: D(11), tijd: '20:00', totaal: null, was: null } }, t = wereld({ lijst: [tafel('t', 13, '20:00')] }, { eerder }); assert.deepEqual(t.stand({ oud: reis('v2', 12), nieuw: reis('v1', 10) }), ['Tafel t gaat-mee']);
  assert.deepEqual(wereld({ lijst: [tafel('t', 13, '20:00')] }, { eerder }).stand({ terug: true, oud: terug('t1', 14), nieuw: terug('t2', 12) }), ['Tafel t zelf']);
  assert.deepEqual(wereld({ lijst: [kamer('k', 20, 22)] }, { eerder: { k: { keuze: 'A', titel: 'A', van: D(18), tot: null } } }).stand({ oud: reis('v2', 12), nieuw: reis('v1', 10) }), ['Kamer k klopt'], 'een kamer die gewoon past, blijft');
  /* alleen het begin of alleen het eind klopt niet: dan past de eerste boeking ook niet */
  const dertien = { t: { keuze: 'terug', titel: 'T', van: D(13), tijd: '20:00', totaal: 0, was: 0 } }; assert.deepEqual(wereld({ lijst: [tafel('t', 12, '20:00', { bestemming: 'Porto' })] }, { eerder: dertien }).stand({ oud: reis('v2', 11), nieuw: reis('v3', 10) }), ['Tafel t klopt'], 'eerst de 13e, nu de 12e, en de reis gaat nog een dag naar voren: de aanvraag blijft staan');
  const K = (keuze, tot) => ({ keuze, titel: keuze, van: D(10), tot: D(tot), totaal: 1, was: 1 }); assert.equal(wereld({ lijst: [kamer('k', 10, 13)] }, { eerder: { k: K('terug', 12) }, opties: { verblijf: [K('n', 14)] } }).rest({ terug: true, oud: terug('t1', 13), nieuw: terug('t2', 14) })[0].vervang.keuze, 'n', 'de eerste kamer liep tot de 12e, en hij blijft tot de 14e');
});
test('minder reizigers: wat voor het oude aantal staat ziet u, uw eigen agenda en vlucht niet', () => {
  const lijst = [kamer('twee', 10, 12), kamer('drie', 10, 12, { personen: 3 }), kamer('geen', 10, 12, { personen: undefined }), tafel('t3', 10, '20:00', { personen: 3 }), { soort: 'agenda', titel: 'Kapper', van: D(10) }, { soort: 'vlucht', titel: 'Vlucht', van: D(10) }];
  const w = wereld({ lijst, stuk: () => { throw new Error('x'); } }, { vervoer: { regels: [{ soort: 'rit', titel: 'Taxi' }], bijkomend: 5 } }), r = w.uit.minder('lid', { orderId: 'or1', boekingen: [], oud: reis('v1', 10), nieuw: reis('v1', 10), aantal: 2 });
  assert.deepEqual(r.regels.map(x => x.titel), ['Taxi', 'Kamer drie', 'Kamer geen', 'Tafel t3']); assert.deepEqual([r.bijkomend, r.stil], [5, ['stuk']]); assert.equal(r.regels[1].uitleg, 'Dit staat voor 3 personen. Pas het aan als dat niet meer klopt.'); assert.equal(r.regels[2].uitleg, 'Er gaat iemand minder mee. Pas dit aan als het aantal niet meer klopt.'); assert.deepEqual(w.log[0], ['vervoer', 'lid', 'or1', 'v1', 2]);
});
test('na het akkoord: elke vervanger apart, met zijn eigen antwoord', () => {
  const w = wereld({}, { antwoord: { nee: { error: 'Niet meer vrij.' }, staat: { error: 'Niet meer vrij.', staat: true }, terug: { ok: true, titel: 'Huis A', terug: true } } }), k = (keuze, soort = 'verblijf') => ({ soort, kenmerk: 'k', keuze, van: D(12), totaal: 5 });
  assert.deepEqual(w.uit.vervang({ key: 'lid' }, [k('X'), k('nee'), k('staat'), k('terug'), k('stuk'), k('X', 'auto'), null]), { gevraagd: ['Nieuw X'], hersteld: ['Huis A'], mislukt: ['Niet meer vrij.', 'Niet meer vrij. Uw oude boeking staat er nog.', 'Aanvragen lukte nu niet. Kijk na of uw boeking er nog staat.', 'Dit kan RTG niet vervangen.', 'Dit kan RTG niet vervangen.'] });
  assert.deepEqual(w.log[0], ['vraag', { kenmerk: 'k', keuze: 'X', van: D(12), tot: '', totaal: 5 }]); assert.equal(w.uit.vervang({}, Array(20).fill(k('X'))).gevraagd.length, 12); for (const fout of [null, 'x', { 0: k('X') }]) assert.deepEqual(w.uit.vervang({}, fout), { gevraagd: [], hersteld: [], mislukt: [] });
});

test('waar de gevolgen vandaan komen: de bronnen van het lid, met de klok van de zaak', async () => {
  const zaken = [{ code: 'NL1', type: 'hotel', city: 'Haarlem', tijdzone: 'Europe/Madrid' }, { code: 'PT1', type: 'restaurant', city: 'Porto', tijdzone: 'Europe/Lisbon' }, { code: 'LUCHT', type: 'luchthaven', city: 'Ibiza' }], meld = [];
  let stil = []; const kern = { reiswereld: { komend: () => ({ komend: [{ soort: 'verblijf', status: 'bevestigd', titel: 'Kamer', plek: { zaak: 'PT1' } }, { soort: 'verblijf', status: 'geweigerd' }, { soort: 'vlucht', titel: 'Vlucht', plek: { zaak: 'PT1' } }, { soort: 'trip', titel: 'Zonder plek' }].concat(['afgewezen', 'geannuleerd', 'no-show', 'uitgecheckt'].map(status => ({ status }))), stil }) },
    ervaringLid: { tafelHerstel: 'tafels', agendaVoor: () => ({ dagen: [{ items: [{ soort: 'reservering', titel: 'Eten', datum: D(10), tijd: '20:00', ref: 't1', zaak: 'PT1', personen: 2 }, { soort: 'event', titel: 'Feest', datum: D(10), ref: 'e1', zaak: 'NL1' }, { soort: 'verjaardag', titel: 'Niet van een zaak' }] }, { items: [{ soort: 'rit', titel: 'Rit', datum: D(11), tijd: '09:00', ref: 'r1' }] }] }) },
    agenda: { lijst: () => [{ titel: 'Kapper', datum: D(10), tijd: '09:00', id: 'a1' }, { titel: 'Klaar', gedaan: true }] }, verblijfHerstel: 'kamers', reispolis: 'polis', mobiliteitReis: 'vervoer', reiswijzer: p => 'wijzer ' + p, paspoortLevensloop: { paspoortVervaldatumVan: k => 'pas ' + k }, notify: melding((k, m) => meld.push([k, m])) };
  const r = require('../server/kern/luchthaven/reislagen')(() => kern, { data: { suppliers: zaken } }), lagen = r.lagenVan('lid'); assert.deepEqual(Object.keys(lagen), ['reizen en verblijven', 'tafels en evenementen', 'uw eigen agenda']);
  const eerst = lagen['reizen en verblijven'](); assert.deepEqual(Array.from(eerst, x => [x.titel, x.zone]), [['Kamer', 'Europe/Lisbon'], ['Vlucht', null], ['Zonder plek', null]]); assert.equal(eerst.onvolledig, false); stil = ['iets']; assert.equal(lagen['reizen en verblijven']().onvolledig, true);
  assert.deepEqual(lagen['tafels en evenementen'](), [{ soort: 'reservering', titel: 'Eten', van: D(10), tijd: '20:00', kenmerk: 't1', zone: 'Europe/Lisbon', bestemming: 'Porto', personen: 2, link: '/apps/foodcourt.html' }, { soort: 'event', titel: 'Feest', van: D(10), tijd: null, kenmerk: 'e1', zone: 'Europe/Madrid', bestemming: 'Haarlem', personen: null, link: null }, { soort: 'rit', titel: 'Rit', van: D(11), tijd: '09:00', kenmerk: 'r1', zone: null, bestemming: null, personen: null, link: null }]);
  assert.deepEqual(lagen['uw eigen agenda'](), [{ soort: 'agenda', titel: 'Kapper', van: D(10), tijd: '09:00', kenmerk: 'a1', link: '/apps/agenda.html' }]);
  assert.deepEqual(['RTG Airport', 'Porto', 'rtg airport', null].map(r.stadVan), ['Ibiza', 'Porto', 'Ibiza', null]); assert.equal(require('../server/kern/luchthaven/reislagen')(() => kern, { data: {} }).stadVan('RTG Airport'), 'RTG Airport', 'zonder luchthaven in de lijst blijft de naam staan'); assert.equal(require('../server/kern/luchthaven/reislagen')(() => kern, null).stadVan('RTG Airport'), 'RTG Airport');
  assert.deepEqual([r.herstelVan('verblijf'), r.herstelVan('reservering'), r.herstelVan('auto')], ['kamers', 'tafels', null]); kern.ervaringLid = null; assert.equal(r.herstelVan('reservering'), null); assert.deepEqual([r.polisVan(), r.vervoerVan(), r.reiswijzerVan('Rome'), r.paspoortTotVan('lid')], ['polis', 'vervoer', 'wijzer Rome', 'pas lid']);
  await r.meldLeden([['lid', 'Titel', 'Tekst']]); assert.deepEqual(meld, [['lid', { icon: 'vluchten', title: 'Titel', body: 'Tekst', scope: 'vluchten' }]]);
});
