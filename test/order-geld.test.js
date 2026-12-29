/* HET GELD BIJ EEN WIJZIGING, OP DE CENT (kern/luchthaven/order-geld.js), los van
   orders en opslag. test/vluchtorder-pech.test.js doet het met hele reizen; hier
   staat precies waar elke euro blijft. Wat hier bewezen wordt:
   - elke euro houdt de strengste van zijn oude en zijn nieuwe voorwaarde, ook na
     een tweede ruil, en wat er nu bijkomt krijgt die van de nieuwe vlucht;
   - geld blijft bij zijn kaartje (traject en airline), de rest landt streng op streng;
   - heen en weer ruilen maakt van geld dat niet terugkomt geen geld dat wel
     terugkomt: van wat er dan weer bij komt is dat niet bekend;
   - wat de airline in de plaats geeft staat los van wat de reiziger zelf koos;
   - het restje van het afronden raakt niet weg, en een kaartje van niets breekt niets;
   - bij dezelfde airline blijven kost nooit iets van wat er terugkwam;
   - bijbetalen na pech is nooit meer dan annuleren en dezelfde vluchten los kopen;
   - terug, onbekend en kwijt zijn samen altijd wat er betaald is.
   Draai los: node --test test/order-geld.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { omboeken, terugVan } = require('../server/kern/luchthaven/order-geld');
const { stand } = require('../server/kern/luchthaven/order-stand');
const V = require('../server/kern/luchthaven/verbinding');

const plek = label => ({ plaats: label, label, lat: 40, lng: 1 });
/* Een vlucht van een uur in 2099: [van, naar, vertrek, prijs, voorwaarde]. */
const los = (id, [van, naar, tijd, prijs, terugDeel], airline, meer) => Object.assign({ id, nummer: id.toUpperCase(), soort: van === 'RTG' ? 'vertrek' : 'elders', status: 'gepland', bestemming: naar, datum: '2099-03-10', tijd,
  verkoop: { stoelen: 9, prijs, terugDeel, airline: airline || null, samen: null, minOverstap: 0, vertrek: van === 'RTG' ? null : plek(van), aankomst: Object.assign(plek(naar), { minuten: 60 }) } }, meer);
const betaald = l => ({ boekingen: [], prijzen: l.map(v => v.verkoop.prijs) });
/* Van `oud` naar `nieuw`; `mis` is of de airline of de overstap het liet afweten. */
function ruil(oud, nieuw, mis, deel) {
  const l = { vluchten: oud.concat(nieuw.filter(v => !oud.includes(v))) }, id = rij => rij.map(v => v.id).join('+');
  return omboeken(stand(l, { heen: id(oud) }, 'heen'), deel || betaald(oud), V.verbinding(l, id(nieuw)), !!mis);
}
/* Wat annuleren van deze stukken oplevert, met de functie die echt annuleert. */
const terugDaarna = (stukken, delen) => { const t = terugVan({ vluchten: stukken.map(x => x.v) }, { heen: stukken.map(x => x.id).join('+'), terug: null }, delen.map(heen => ({ heen })), ['heen']); return { zeker: t.zeker, onbekend: t.onbekend }; };
const som = rij => rij.reduce((a, b) => a + b, 0), rond = d => (Array.isArray(d) ? d.map(([deel, p]) => [Math.round(deel * 10000) / 10000, p]) : d);

test('zelf iets anders kiezen: oud geld houdt de strengste voorwaarde, nieuw geld krijgt de nieuwe', () => {
  const twee = [los('a', ['RTG', 'Parijs', '08:00', 10000, 100]), los('b', ['Parijs', 'Oslo', '12:00', 5000, 0])];
  let r = ruil(twee, [los('c', ['RTG', 'Oslo', '09:00', 12000, 50])]); assert.deepEqual([r.bij, r.kwijt, r.houdt, r.pech, r.deel.prijzen, r.deel.terugDeel.map(rond), r.deel.eruit], [-3000, 0, 0, false, [12000], [[[0.4167, 0], [0.5833, 50]]], undefined], 'er gaat 30 euro uit, en dat is geld dat terugkwam');
  r = ruil([los('a', ['RTG', 'Oslo', '08:00', 10000, 0])], [los('c', ['RTG', 'Oslo', '09:00', 30000, 100])]); assert.deepEqual([r.bij, r.deel.prijzen, r.deel.terugDeel.map(rond)], [20000, [30000], [[[0.3333, 0], [0.6667, 100]]]]);
  const c = los('c', ['RTG', 'Oslo', '09:00', 30000, 100]); assert.deepEqual(terugDaarna([V.stuk(c)], [r.deel]), { zeker: 20000, onbekend: 0 }, 'wat hij bijbetaalde komt terug, de rest blijft weg');
  /* en nog een keer: het mengsel gaat mee, en hetzelfde percentage telt bij elkaar op */
  const na = ruil([c], [los('d', ['RTG', 'Oslo', '10:00', 60000, 50])], false, r.deel); assert.deepEqual([na.bij, na.deel.terugDeel.map(rond)], [30000, [[[0.1667, 0], [0.8333, 50]]]]);
  const half = [los('a', ['RTG', 'Parijs', '08:00', 10000, 50]), los('b', ['Parijs', 'Oslo', '12:00', 20000, 50])]; assert.deepEqual(ruil(half, [los('e', ['RTG', 'Oslo', '09:00', 60000, 100])]).deel.terugDeel.map(rond), [[[0.5, 50], [0.5, 100]]]);
  assert.deepEqual(ruil(half, [los('e', ['RTG', 'Oslo', '09:00', 20000, 50])]).deel.terugDeel, [50], 'een voorwaarde is gewoon een getal');
  assert.deepEqual(ruil(twee, [twee[0], los('f', ['Parijs', 'Oslo', '13:00', 5000, 100])]).deel.terugDeel, [100, 0], 'wat blijft houdt zijn eigen voorwaarde');
});

test('heen en weer ruilen: streng geld blijft streng, en wat terugkwam blijft terugkomen', () => {
  const recht = (id, prijs, d) => los(id, ['RTG', 'Oslo', '08:00', prijs, d]), zeker = (v, deel) => terugDaarna([V.stuk(v)], [deel]).zeker;
  /* X (niets terug) voor een kaartje van vijf euro, en daarna voor een van honderd dat wel terugkomt */
  const x = recht('x', 10000, 0), b = recht('b', 500, 100), a = recht('a', 10000, 100); assert.equal(zeker(a, ruil([x], [a]).deel), 0);
  let r = ruil([x], [b]); assert.deepEqual([r.bij, r.deel.terugDeel, r.deel.eruit], [-9500, [0], [[9500, 0]]]); r = ruil([b], [a], false, r.deel); assert.deepEqual([r.bij, r.deel.terugDeel.map(rond), zeker(a, r.deel), r.deel.eruit], [9500, [[[0.05, 0], [0.95, null]]], 0, undefined], 'via een omweg krijgt hij niets zeker terug: of die 95 euro eerder terugkwam weten we niet');
  assert.deepEqual(ruil([b], [recht('n', 10000, 0)], false, ruil([x], [b]).deel).deel.terugDeel, [0], 'geeft het nieuwe kaartje zelf niets terug, dan is dat wel bekend');
  r = ruil([b], [recht('d', 12000, 100)], false, ruil([x], [b]).deel); assert.deepEqual([r.bij, zeker(recht('d', 12000, 100), r.deel)], [11500, 2000], 'wat er echt nieuw bij komt krijgt wel de nieuwe voorwaarde');
  /* vier keer tussen 200 en 100 euro, allebei helemaal terug, met honderd euro streng geld erin */
  const duur = recht('e', 20000, 100), half = recht('f', 10000, 100); let deel = ruil([x], [duur]).deel; for (let i = 0; i < 4; i++) { assert.equal(zeker(duur, deel), 10000, 'keer ' + i); deel = ruil([half], [duur], false, ruil([duur], [half], false, deel).deel).deel; }
  /* onbekend geld dat wegging komt ook als onbekend terug, en streng gaat voor */
  r = ruil([los('o', ['RTG', 'Parijs', '08:00', 5000, null]), los('p', ['Parijs', 'Oslo', '12:00', 5000, 0])], [recht('g', 1000, 100)]); assert.deepEqual([r.deel.terugDeel, r.deel.eruit], [[0], [[4000, 0], [5000, null]]]);
  r = ruil([recht('g', 1000, 100)], [recht('h', 6000, 100)], false, r.deel); assert.deepEqual([r.deel.terugDeel.map(rond), r.deel.eruit], [[[[0.1667, 0], [0.8333, null]]], [[4000, null]]]);
});

test('geld blijft bij zijn kaartje: twee losse vluchten een dag verschuiven kost niets van wat terugkwam', () => {
  const dag = (n, een, twee) => [los('a' + n, ['RTG', 'Parijs', '08:00', 10000, een], 'Een'), los('b' + n, ['Parijs', 'Oslo', '12:00', 10000, twee], 'Twee')], rijen = [dag(1, 0, 100), dag(2, 0, 100)];
  let deel = betaald(rijen[0]); for (let i = 0; i < 6; i++) { const r = ruil(rijen[i % 2], rijen[(i + 1) % 2], false, deel); assert.deepEqual([r.bij, r.deel.terugDeel], [0, [0, 100]]); deel = r.deel; }
  assert.deepEqual(ruil(rijen[0], dag(3, 100, 0)).deel.terugDeel, [0, 0], 'draaien de voorwaarden om, dan geeft geen van beide airlines nog iets over haar eigen kaartje');
  assert.deepEqual(ruil(dag(4, null, 100), dag(5, 100, 50)).deel.terugDeel, [null, 50]);
  /* wordt het strenge kaartje goedkoper, dan gaat dat geld eruit en niet dat van het andere */
  const [a, b] = dag(6, 0, 100), r = ruil(rijen[0], [Object.assign(a, { verkoop: { ...a.verkoop, prijs: 5000 } }), b]); assert.deepEqual([r.bij, r.deel.prijzen, r.deel.terugDeel, r.deel.eruit], [-5000, [5000, 10000], [0, 100], [[5000, 0]]]);
  /* een andere airline op hetzelfde traject, en dezelfde airline via een andere stad */
  const via = (een, twee, stad, d1, d2) => [los('v' + stad + d1, ['RTG', stad, '08:00', 10000, d1], een), los('w' + stad + d1, [stad, 'Oslo', '12:00', 10000, d2], twee)];
  assert.deepEqual([ruil(rijen[0], via('Drie', 'Vier', 'Parijs', 100, 0)).deel.terugDeel, ruil(rijen[0], via('Twee', 'Een', 'Rome', 0, 100)).deel.terugDeel], [[0, 0], [0, 0]]);
  assert.deepEqual(ruil(rijen[0], via('Drie', 'Vier', 'Rome', 100, 0)).deel.terugDeel, [100, 0], 'een heel andere reis: dan landt streng op streng, en wat terugkwam blijft terugkomen');
});

test('dezelfde airline via een andere stad: het strengste geld landt op de strengste vlucht, in welke volgorde ze ook liggen', () => {
  const via = (kop, stad, d1, d2, een, twee) => [los(kop + '1', ['RTG', stad, '08:00', 10000, d1], een), los(kop + '2', [stad, 'Oslo', '12:00', 10000, d2], twee)], van = via('a', 'Parijs', 0, 100, 'Een', 'Een');
  for (const [een, twee] of [['Een', 'Een'], ['Drie', 'Vier']]) for (const [d1, d2] of [[100, 0], [0, 100]]) {
    const naar = via('b', 'Rome', d1, d2, een, twee), r = ruil(van, naar); assert.deepEqual([r.bij, r.deel.terugDeel, terugDaarna(naar.map(V.stuk), [r.deel]).zeker], [0, [d1, d2], 10000], een + ' en ' + twee + ': ' + d1 + ' en ' + d2);
  }
  /* ook als geen van beide niets teruggeeft: het geld van 30% hoort op de vlucht van 30%, en die ligt achteraan */
  const p = [los('p', ['RTG', 'Parijs', '09:00', 10000, 100]), los('q', ['Parijs', 'Oslo', '13:00', 20000, 30])], r = ruil([los('a', ['RTG', 'Oslo', '08:00', 7000, 30], 'Een')], p); assert.deepEqual([r.bij, r.deel.terugDeel, terugDaarna(p.map(V.stuk), [r.deel])], [23000, [100, 30], { zeker: 16000, onbekend: 0 }]);
  /* en niets terug gaat voor onbekend: wat we van Q niet weten, wordt niet stil niets */
  const drie = [los('p', ['RTG', 'Lyon', '09:00', 10000, 100], 'Twee'), los('q', ['Lyon', 'Parijs', '13:00', 10000, null], 'Drie'), los('r', ['Parijs', 'Bergen', '17:00', 10000, 0], 'Vier')], z = ruil([los('a', ['RTG', 'Oslo', '08:00', 10000, 0], 'Een'), los('z', ['Oslo', 'Bergen', '12:00', 20000, 100], 'Zes')], drie);
  assert.deepEqual([z.deel.terugDeel, terugDaarna(drie.map(V.stuk), [z.deel])], [[100, null, 0], { zeker: 10000, onbekend: 10000 }]);
});

test('bijbetalen na pech is nooit meer dan annuleren en dezelfde vluchten los kopen', () => {
  /* A (€ 200) is geschrapt, B (€ 50) hoorde daar los bij; alles komt helemaal terug */
  const a = los('a', ['RTG', 'Rome', '08:00', 20000, 100], 'Een', { status: 'geannuleerd' }), b = los('b', ['Rome', 'Oslo', '14:00', 5000, 100], 'Drie'), naar = (stad, prijs) => [los('c' + stad, ['RTG', stad, '09:00', 5000, 100], 'Twee'), los('d' + stad, [stad, 'Oslo', '16:00', prijs, 100], 'Vier')];
  const zo = rij => { const r = ruil([a, b], rij, true); assert.equal(som(r.deel.prijzen), 25000 + r.bij - r.kwijt); return r.bij; };
  assert.deepEqual([zo(naar('Parijs', 12000)), zo(naar('Rome', 12000))], [-8000, -8000], 'even duur is even duur: ook via Rome, waar de airline haar stuk vervangt');
  assert.equal(zo(naar('Rome', 60000)), 40000, 'ook als hij bijbetaalt'); assert.equal(zo([naar('Rome', 0)[0], b]), 0, 'zijn eigen vlucht blijft staan: dan geeft de airline niets terug, en betaalt hij niets');
  /* is wat de airline geeft wel zo duur als wat zij vervangt, dan is dat stuk voor haar */
  assert.equal(zo([los('e', ['RTG', 'Rome', '09:00', 20000, 100], 'Twee'), naar('Rome', 12000)[1]]), 7000); assert.equal(zo([los('f', ['RTG', 'Rome', '09:00', 90000, 100], 'Twee'), naar('Rome', 12000)[1]]), 7000, 'hoe duur ook');
  /* een terugreis waarin een losse overstap misging (een half uur), en waarvan de heenreis soms ook niet doorgaat */
  const h = los('h', ['RTG', 'Oslo', '06:00', 5000, 100], 'Een', { status: 'geannuleerd' }), t1 = los('t1', ['Oslo', 'Parijs', '14:00', 20000, 100], 'Een'), t2 = los('t2', ['Parijs', 'Gent', '15:30', 4000, 0], 'Twee'), n1 = los('n1', ['Oslo', 'Parijs', '18:00', 6000, 100], 'Een'), n2 = los('n2', ['Parijs', 'Gent', '22:00', 5000, 0], 'Twee');
  const l = { vluchten: [h, t1, t2, n1, n2] }, wissel = status => { h.status = status; const st = stand(l, { heen: 'h', terug: 't1+t2' }, 'terug'); return omboeken(st, betaald([t1, t2]), V.verbinding(l, 'n1+n2'), true).bij; };
  assert.deepEqual([wissel('gepland'), wissel('geannuleerd')], [-9000, -9000], 'hulp van de airline is nooit duurder dan zelf wisselen');
  /* geeft T1 maar de helft terug, dan is N1 duurder dan dat, en goedkoper dan wat hij kostte */
  t1.verkoop.terugDeel = 50; t1.verkoop.prijs = 8000; assert.deepEqual([wissel('gepland'), wissel('geannuleerd')], [3000, 3000]);
  /* is de laatste vlucht van de terugreis zelf ook geschrapt, dan is de hele nieuwe route voor de airline */
  const t3 = los('t3', ['Gent', 'RTG', '20:00', 2000, 0], 'Een', { status: 'geannuleerd' }), n3 = los('n3', ['Oslo', 'Lyon', '18:00', 20000, 0], 'Een'), n4 = los('n4', ['Lyon', 'RTG', '22:00', 20000, 0], 'Een'); t2.tijd = '17:00'; l.vluchten.push(t3, n3, n4);
  for (const status of ['gepland', 'geannuleerd']) { h.status = status; const st = stand(l, { heen: 'h', terug: 't1+t2+t3' }, 'terug'); assert.deepEqual([st.mee, omboeken(st, betaald([t1, t2, t3]), V.verbinding(l, 'n3+n4'), true).bij], [status === 'geannuleerd', 0], status); }
});

test('een nieuwe vlucht telt maar voor een stuk, ook als de route dezelfde steden in een andere volgorde aandoet', () => {
  /* O1 en O3 zijn geschrapt en hoorden los bij elkaar. N2 (Gent naar Parijs) ligt op de weg van allebei; samen kosten N1, N2 en N3 minder dan O1 en O3 */
  const WEG = { status: 'geannuleerd' }, oud = [los('o1', ['RTG', 'Rome', '06:00', 10000, 0], 'Een', WEG), los('o2', ['Rome', 'Gent', '10:00', 1000, 0], 'Twee'), los('o3', ['Gent', 'Parijs', '14:00', 10000, 0], 'Vier', WEG), los('o4', ['Parijs', 'Oslo', '18:00', 5000, 0], 'Drie')];
  const r = ruil(oud, [los('n1', ['RTG', 'Gent', '07:00', 100, 0], 'Zes'), los('n2', ['Gent', 'Parijs', '11:00', 10000, 0], 'Vier'), los('n3', ['Parijs', 'Rome', '15:00', 100, 0], 'Zes'), los('n4', ['Rome', 'Oslo', '19:00', 20000, 0], 'Zes')], true);
  assert.deepEqual([r.bij, r.kwijt], [10200, 6000], 'annuleren geeft zeker 200 euro, en los kosten ze 302'); assert.equal(som(r.deel.prijzen), 26000 + r.bij - r.kwijt);
  /* de airline laat haar deel van de terugreis (T1) meegaan, en T3 is zelf geschrapt: M2 ligt op de weg van allebei. Zonder die hulp kost het niets, met haar dus ook niet */
  const h = los('h', ['RTG', 'Oslo', '05:00', 30000, 100], 'Twee'), t = [los('t1', ['Oslo', 'Rome', '09:00', 5000, null], 'Twee'), los('t2', ['Rome', 'Lyon', '12:00', 1000, 0], 'Vier'), los('t3', ['Lyon', 'Gent', '15:00', 100, 100], 'Een', WEG), los('t4', ['Gent', 'RTG', '18:00', 5000, 0], 'Vijf')];
  const m = [los('m1', ['Oslo', 'Lyon', '10:00', 0, 0], 'Zes'), los('m2', ['Lyon', 'Rome', '13:00', 3000, 0], 'Zes'), los('m3', ['Rome', 'Gent', '16:00', 10000, 0], 'Zes'), los('m4', ['Gent', 'RTG', '19:00', 5000, 0], 'Zes')], l = { vluchten: [h, ...t, ...m] };
  for (const status of ['gepland', 'geannuleerd']) { h.status = status; const st = stand(l, { heen: 'h', terug: 't1+t2+t3+t4' }, 'terug'); assert.deepEqual([st.mee, omboeken(st, betaald(t), V.verbinding(l, 'm1+m2+m3+m4'), true).bij], [status === 'geannuleerd', 0], status); }
});

test('wat de airline schrapte telt voor zijn volle prijs, en gaat de hele terugreis kosteloos mee, dan blijft de eigen voorwaarde', () => {
  /* A (€ 200, zelf niets terug) is geschrapt, B (€ 50) hoorde daar los bij: annuleren geeft € 250, en dezelfde nieuwe vluchten los kosten € 170 */
  const a = los('a', ['RTG', 'Rome', '08:00', 20000, 0], 'Een', { status: 'geannuleerd' }), b = los('b', ['Rome', 'Oslo', '14:00', 5000, 100], 'Drie'), r = ruil([a, b], [los('c', ['RTG', 'Rome', '09:00', 5000, 100], 'Twee'), los('d', ['Rome', 'Oslo', '15:00', 12000, 100], 'Vier')], true);
  assert.deepEqual([r.bij, r.deel.prijzen, r.deel.terugDeel], [-8000, [5000, 12000], [100, 100]]);
  /* de airline schrapte de heenreis en laat de goede terugreis meegaan naar een vlucht die zelf maar de helft teruggeeft */
  const h = los('h', ['RTG', 'Oslo', '08:00', 10000, 0], 'Een', { status: 'geannuleerd' }), t = los('t', ['Oslo', 'RTG', '18:00', 20000, 100], 'Een'), n = los('n', ['Oslo', 'RTG', '20:00', 5000, 50], 'Een'), l = { vluchten: [h, t, n] };
  const st = stand(l, { heen: 'h', terug: 't' }, 'terug'), na = omboeken(st, betaald([t]), V.verbinding(l, 'n'), true); assert.deepEqual([st.mee, na.bij, na.deel.terugDeel, terugDaarna([V.stuk(n)], [na.deel])], [true, 0, [100], { zeker: 20000, onbekend: 0 }]);
});

test('na een gemiste zelfstandige overstap komt wat nog terugkwam er wel uit', () => {
  /* A landt te laat voor B; A is nog niet weg en komt helemaal terug, B is weg */
  const van = d => [los('a', ['RTG', 'Parijs', '10:30', 20000, d], 'Een'), los('b', ['Parijs', 'Oslo', '12:00', 5000, 0], 'Twee')], naar = prijs => [los('d', ['RTG', 'Oslo', '14:00', prijs, 0], 'Drie')];
  const zo = (d, prijs) => { const r = ruil(van(d), naar(prijs), true); assert.equal(som(r.deel.prijzen), 25000 + r.bij - r.kwijt); return [r.bij, r.kwijt, r.deel.prijzen[0]]; };
  assert.deepEqual([zo(100, 12000), zo(50, 12000), zo(50, 4000), zo(0, 12000), zo(100, 30000)], [[-8000, 5000, 12000], [-8000, 5000, 12000], [-10000, 5000, 10000], [0, 5000, 20000], [10000, 5000, 30000]], 'niet meer dan annuleren zou geven, en niet meer dan het verschil');
});

test('niets terug wint altijd, daarna onbekend; en wie niets opgaf heet onbekend', () => {
  const van = d => los('a', ['RTG', 'Oslo', '08:00', 10000, d]), naar = d => los('c', ['RTG', 'Oslo', '09:00', 10000, d]);
  for (const [oud, nieuw, wordt] of [[0, 100, 0], [100, 0, 0], [0, null, 0], [null, 0, 0], [null, 100, null], [100, null, null], [50, 100, 50], [100, 50, 50], [100, undefined, null], [undefined, 100, null]]) assert.deepEqual(ruil([van(oud)], [naar(nieuw)]).deel.terugDeel, [wordt], oud + ' naar ' + nieuw);
  for (const d of [0, 50, null]) assert.deepEqual(ruil([Object.assign(van(d), { status: 'geannuleerd' })], [naar(100)], true).deel.terugDeel, [d], 'koos de airline de vlucht, dan verandert er niets: ' + d);
});

test('een kaartje van niets: geen voorwaarde om te mengen, en geen deling door nul', () => {
  const nul = [los('a', ['RTG', 'Parijs', '08:00', 0, 100]), los('b', ['Parijs', 'Oslo', '12:00', 0, 50])];
  let r = ruil(nul, [los('c', ['RTG', 'Oslo', '09:00', 0, 20])]); assert.deepEqual([r.bij, r.deel.prijzen, r.deel.terugDeel], [0, [0], [20]]);
  r = ruil(nul, [los('c', ['RTG', 'Oslo', '09:00', 500, 20])]); assert.deepEqual([r.bij, r.deel.terugDeel], [500, [20]], 'er zit alleen nieuw geld in');
  nul.forEach(v => { v.status = 'geannuleerd'; }); r = ruil(nul, [los('c', ['RTG', 'Oslo', '09:00', 900, 20])], true); assert.deepEqual([r.bij, r.deel.prijzen, r.deel.terugDeel], [0, [0], [null]]);
});

test('een reis die op twee plekken misging: de airline vervangt haar deel, de reiziger betaalt het zijne, en dat loopt niet door elkaar', () => {
  /* A landt om 11:30, B ging om 12:00 (zelf overgestapt, half terug), en C is geschrapt door Drie */
  const a = los('a', ['RTG', 'Parijs', '10:30', 10000, 100], 'Een'), b = los('b', ['Parijs', 'Oslo', '12:00', 8000, 50], 'Twee'), c = los('c', ['Oslo', 'Bergen', '16:00', 6000, 100], 'Drie', { status: 'geannuleerd' });
  const b2 = los('b2', ['Parijs', 'Oslo', '18:00', 20000, 0], 'Twee'), c2 = los('c2', ['Oslo', 'Bergen', '22:00', 9000, 50], 'Drie'), r = ruil([a, b, c], [a, b2, c2], true);
  assert.deepEqual([r.bij, r.kwijt, r.houdt, r.verloren, r.pech], [16000, 4000, 4000, 1, true]);
  assert.deepEqual([r.deel.prijzen, r.deel.terugDeel, r.deel.kwijt], [[10000, 20000, 6000], [100, 0, 100], 4000], 'C2 houdt het geld en de voorwaarde van C, B2 krijgt zijn eigen'); assert.equal(som(r.deel.prijzen), 24000 + r.bij - r.kwijt);
  /* rechtstreeks naar Bergen: niets komt langs Oslo, dus C telt mee voor wat hij kostte */
  const x = los('x', ['Parijs', 'Bergen', '21:00', 50000, 30], 'Vier'), s = ruil([a, b, c], [a, x], true); assert.deepEqual([s.bij, s.kwijt, s.deel.prijzen, s.deel.terugDeel], [40000, 4000, [10000, 50000], [100, 30]]); assert.equal(som(s.deel.prijzen), 24000 + s.bij - s.kwijt);
  /* had C zelf geen terugbetaling: geschrapt is geschrapt, dus als tegoed telt hij heel, ook als de nieuwe reis goedkoper is */
  c.verkoop.terugDeel = 0; const zelf = (prijs, d) => { const k = ruil([a, b, c], [a, los('y', ['Parijs', 'Bergen', '21:00', prijs, d], 'Vijf')], true); return [k.bij, k.deel.prijzen[1], k.deel.terugDeel[1]]; };
  assert.deepEqual([zelf(10000, 100), zelf(3000, 100)], [[0, 10000, 100], [-7000, 3000, 100]]); c.verkoop.terugDeel = 100;
  /* een tweede keer pech telt op bij de eerste */
  assert.equal(ruil([a, b, c], [a, b2, c2], true, { boekingen: [], prijzen: [10000, 8000, 6000], kwijt: 500 }).deel.kwijt, 4500);
  /* goedkoper dan wat er nog van hem was: dat verschil verdampt niet */
  const goedkoop = ruil([a, b], [a, los('b3', ['Parijs', 'Oslo', '18:00', 1000, 0], 'Twee')], true); assert.deepEqual([goedkoop.bij, goedkoop.deel.prijzen], [-3000, [10000, 1000]]);
});

test('de terugreis gaat kosteloos mee, maar wat daar los achteraan zat is voor de reiziger', () => {
  const h = los('h', ['RTG', 'Oslo', '08:00', 5000, 100], 'Een', { status: 'geannuleerd' }), t1 = los('t1', ['Oslo', 'Parijs', '12:00', 7000, 60], 'Een'), t2 = los('t2', ['Parijs', 'Gent', '16:00', 4000, 50], 'Twee'), n1 = los('n1', ['Oslo', 'Parijs', '18:00', 30000, 0], 'Een'), n2 = los('n2', ['Parijs', 'Gent', '22:00', 9000, 100], 'Twee');
  const l = { vluchten: [h, t1, t2, n1, n2] }, st = stand(l, { heen: 'h', terug: 't1+t2' }, 'terug'); assert.equal(st.mee, true); const r = omboeken(st, betaald([t1, t2]), V.verbinding(l, 'n1+n2'), true);
  assert.deepEqual([r.pech, r.verloren, r.houdt, r.kwijt, r.bij, r.deel.prijzen, r.deel.terugDeel.map(rond)], [true, 0, 0, 0, 5000, [7000, 9000], [60, [[0.4444, 50], [0.5556, 100]]]], 'T2 vliegt nog en is niet verloren: hij betaalt gewoon het verschil');
  /* is wat hij kiest in zijn geheel goedkoper dan wat hij had, dan is hulp van de airline nooit duurder dan zelf wisselen */
  n1.verkoop.prijs = 1000; n2.verkoop.prijs = 5000; const s = omboeken(st, betaald([t1, t2]), V.verbinding(l, 'n1+n2'), true); assert.deepEqual([s.bij, s.kwijt, som(s.deel.prijzen)], [0, 0, 11000]);
});

test('omboeken op kosten van de airline: het geld gaat naar rato mee, met het restje op het eerste stuk', () => {
  const a = los('a', ['RTG', 'Oslo', '08:00', 10001, 70], 'Een', { status: 'geannuleerd' }), x = los('x', ['RTG', 'Parijs', '09:00', 3000, 0], 'Een'), y = los('y', ['Parijs', 'Oslo', '12:00', 1000, 0], 'Een');
  const r = ruil([a], [x, y], true); assert.deepEqual([r.bij, r.kwijt, r.deel.prijzen, r.deel.terugDeel], [0, 0, [7501, 2500], [70, 70]]);
  x.verkoop.prijs = y.verkoop.prijs = 0; assert.deepEqual(ruil([a], [x, y], true).deel.prijzen, [10001, 0], 'kosten ze niets, dan staat alles bij het eerste');
  /* gaat de airline rechtstreeks, dan valt zijn eerste kaartje niet weg */
  const eerst = los('e', ['RTG', 'Parijs', '07:00', 4000, 0], 'Vier'), kapot = los('k', ['Parijs', 'Oslo', '12:00', 6000, 100], 'Een', { status: 'geannuleerd' }), recht = los('r', ['RTG', 'Oslo', '09:00', 3000, 0], 'Een'), t = ruil([eerst, kapot], [recht], true); assert.equal(t.bij === 0 && t.kwijt === 0, true);
  assert.deepEqual([t.deel.prijzen, t.deel.terugDeel.map(rond)], [[10000], [[[0.6, 100], [0.4, 0]]]], 'zijn eerste kaartje gaat op in het nieuwe, met zijn eigen voorwaarde');
});

test('terug, onbekend en kwijt zijn samen wat er betaald is, ook bij een cent en na het vertrek', () => {
  const v = los('a', ['RTG', 'Oslo', '08:00', 1, 100]), s = [V.stuk(v)], mix = d => ({ prijzen: [1], terugDeel: [d] });
  assert.deepEqual(terugDaarna(s, [mix([[0.5, 100], [0.5, null]])]), { zeker: 1, onbekend: 0 }, 'een halve cent bestaat niet, en twee keer afronden ook niet'); assert.deepEqual(terugDaarna(s, [mix([[0.5, 0], [0.5, null]])]), { zeker: 0, onbekend: 1 });
  const twee = [los('a', ['RTG', 'Parijs', '08:00', 0, 0]), los('b', ['Parijs', 'Oslo', '12:00', 0, 0])].map(V.stuk), deel = (x, y) => ({ prijzen: [1000, 3000], terugDeel: [x, y] });
  assert.deepEqual(terugDaarna(twee, [deel(null, null), deel(50, null), deel(0, 100)]), { zeker: 3500, onbekend: 7000 }, 'drie reizigers bij elkaar opgeteld');
  const kaal = los('k', ['RTG', 'Oslo', '08:00', 0, 0]); kaal.verkoop = null; assert.deepEqual(terugDaarna([V.stuk(kaal)], [{ prijzen: [1000] }]), { zeker: 0, onbekend: 1000 }, 'uit de verkoop gehaald: niet bekend, en geen fout');
  /* de vlucht is weg: een voorwaarde geldt dan niet meer, maar niets blijft niets */
  Object.assign(v, { status: 'vertrokken' }); v.verkoop.prijs = 9000; const na = d => { const l = { vluchten: [v] }; v.verkoop.terugDeel = d; const t = terugVan(l, { heen: 'a', terug: null }, [{ heen: { prijzen: [9000] } }, { heen: { prijzen: [9000], kwijt: 700 } }], ['heen', 'terug']); assert.equal(t.zeker + t.onbekend + t.kwijt, 18700); assert.deepEqual(t.per.at(-1), { nummer: 'Eerder gemiste vluchten', airline: null, zeker: 0, onbekend: 0, kwijt: 700 }); return [t.zeker, t.onbekend, t.kwijt]; };
  assert.deepEqual([na(0), na(50), na(null)], [[0, 0, 18700], [0, 18000, 700], [0, 18000, 700]]);
});
