/* HET REISOVERZICHT (kern/reisoverzicht.js): een lijst per reis, met per dienst of
   hij vaststaat en wat hij kost. Wat hier bewezen wordt:
   - "alles samen" is wat er werkelijk doorgaat: een nee van een zaak, een
     geannuleerde rit en een kamer die wordt vervangen tellen niet dubbel;
   - een prijs die we niet kennen is geen nul, en er staat bij hoeveel dat er zijn;
   - elk bedrag noemt de boeking waar het uit komt;
   - schuift de reis, dan blijft een boeking die niet meeging in de lijst staan, met
     wat er niet past; en alles tot de terugreis hoort erbij, ook na veertien dagen;
   - een nacht bij een overstap is pas geregeld als de kamer die nacht dekt.
   Draai los: node --test test/reisoverzicht.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakReisoverzicht } = require('../server/kern/reisoverzicht');

const D = n => '2099-03-' + String(n).padStart(2, '0');
const deel = (id, van, naar, a, b, meer) => Object.assign({ id, van, naar, vertrek: { datum: D(a), tijd: '10:00' }, aankomst: { datum: D(b), tijd: '12:00' }, overstap: null }, meer);
const verbinding = (...delen) => ({ id: delen.map(d => d.id).join('+'), nummer: delen.map(d => d.id).join(' + '), van: delen[0].van, naar: delen.at(-1).naar, datum: delen[0].vertrek.datum, tijd: delen[0].vertrek.tijd, aankomst: delen.at(-1).aankomst, delen });
const order = (id, heen, meer) => Object.assign({ id, status: 'actief', terugStatus: null, vlucht: { id: heen.id, nummer: heen.nummer, bestemming: heen.naar, datum: heen.datum, tijd: heen.tijd, landt: heen.aankomst && heen.aankomst.datum }, heen, terug: null, totaal: 20000, terugTotaal: 0, historie: [] }, meer);
const naarPorto = d => verbinding(deel('H' + d, 'RTG Airport', 'Porto', d, d)), naarHuis = d => verbinding(deel('T' + d, 'Porto', 'RTG Airport', d, d));

function wereld(orders, bak = {}, heel = [], meer = {}) {
  const zaken = [['A', 'Porto'], ['B', 'Porto'], ['L', 'Lyon'], ['I', 'Ibiza']].map(([code, city]) => ({ code, name: 'Zaak ' + code, city, type: code === 'I' ? 'luchthaven' : 'hotel', events: code === 'A' ? bak.avonden || [] : [] }));
  const kern = { db: { data: { suppliers: zaken } }, mijnVerblijven: () => bak.kamers || [], ervaringLid: { mijnReserveringen: () => bak.tafels || [] }, transactiesLid: { boekingenVanKlant: () => bak.boekingen || [] },
    lucht: { mijnOrders: async (key, kaal) => { assert.deepEqual([key, kaal], ['lid', true], 'zonder andere vluchten te zoeken'); return { orders }; }, stadVan: p => (p === 'RTG Airport' ? 'Ibiza' : p) }, mobiliteitReis: { heelMijn: async () => ({ reizen: heel }) } };
  return maakReisoverzicht({ kern: Object.assign(kern, meer) }).reisoverzicht({ key: 'lid' });
}
/* waar een bedrag woont: de boeking bij zijn eigenaar */
const BRON = (soort, id) => ({ soort, id, beschikbaar: soort === 'ovlijn' ? null : true });
let teller = 0;
const kamer = (code, a, b, status, meer) => Object.assign({ id: 'v' + (++teller), supplierCode: code, supplierName: 'Zaak ' + code, roomName: 'Kamer', aankomst: D(a), vertrek: D(b), totaal: 100 * (b - a), personen: 2, status }, meer);
const tafel = (code, d, status, meer) => Object.assign({ id: 'r' + (++teller), supplierCode: code, supplierName: 'Zaak ' + code, datum: D(d), tijd: '20:00', personen: 2, status }, meer);
const van = (r, soort) => r.diensten.filter(d => d.soort === soort);

test('alles samen: een nee, een vervanger en een onbekende prijs tellen eerlijk', async () => {
  const oud = kamer('A', 10, 13, 'bevestigd'), nieuw = kamer('B', 11, 14, 'aangevraagd', { vervangt: oud.id });
  const schoof = order('or_een', naarPorto(11), { historie: [{ vertrek: D(10) }, { vertrek: D(11) }] });
  const uit = await wereld([schoof], { kamers: [nieuw, oud], tafels: [tafel('A', 12, 'geweigerd'), tafel('B', 11, 'bevestigd'), tafel('B', 13, 'bevestigd', { aanbetalingCenten: 2500, aanbetaling: { centen: 2500, stand: 'betaald', terugCenten: 0, uitleg: 'Vooraf betaald.' } })],
    avonden: [{ id: 'e1', name: 'Nacht', date: D(12), price: 15, guests: [{ key: 'lid', qty: 2 }] }, { id: 'e2', name: 'Open', date: D(12), guests: [{ key: 'lid', qty: 2 }] }, { id: 'e3', name: 'Gratis', date: D(12), price: 0, guests: [{ key: 'lid', qty: 1 }] }] });
  const r = uit.reizen[0], per = t => r.diensten.find(d => d.titel === t);
  assert.equal(r.bedrag, 20000 + 30000 + 2500 + 3000, 'de vlucht, een kamer (niet twee), de aanbetaling en de club'); assert.equal(r.betaald, 2500);
  assert.equal(r.zonderBedrag, 3, 'twee tafels waarvan de rekening nog komt, en een avond zonder prijs');
  assert.deepEqual([per('Open').bedrag, per('Gratis').bedrag, van(r, 'tafel').map(d => d.bedrag)], [null, 0, [null, null, 2500]], 'onbekend is geen nul, en gratis wel');
  const k = van(r, 'verblijf'); assert.equal(k.length, 2); assert.match(k.find(d => d.bron.id === nieuw.id).uitleg, /^Komt in de plaats van Kamer bij Zaak A, zodra de zaak ja zegt/);
  assert.deepEqual(k.map(d => d.telt), [true, false]);
  /* hoort de oude kamer niet bij deze reis, dan telt de aanvraag zelf */
  const los = (await wereld([order('or_een', naarPorto(11))], { kamers: [nieuw, oud] })).reizen[0]; assert.deepEqual([van(los, 'verblijf').map(d => d.id), los.bedrag], [[nieuw.id], 50000]);
});
test('elk bedrag noemt de boeking waar het uit komt', async () => {
  const k = kamer('A', 10, 13, 'bevestigd'), t = tafel('A', 11, 'bevestigd', { aanbetalingCenten: 500 }), b = { ref: 'BK1', supplierCode: 'A', supplierName: 'Zaak A', status: 'bevestigd', activiteitNaam: 'Museum', datum: D(11), price: 24, paid: true };
  const heel = [{ id: 'hr1', orderId: 'or_x', status: 'geboekt', pastNiet: false, onderdelen: [{ id: 'v', soort: 'vlucht' }, { id: 'na-0-t1', soort: 'taxi', titel: 'Taxi', van: 'Veld', naar: 'Hotel', prijs: 1800, bron: BRON('vervoersopdracht', 'R1'), betaald: 0, stand: 'chauffeur bevestigd', signaal: 'vast', past: true, betaling: 'U betaalt na de rit.' },
    { id: 'na-1', soort: 'zelf', titel: 'Lopen', van: 'Halte', naar: 'Hotel', prijs: null, betaald: 0, stand: 'zelf', signaal: 'vast', past: true }, { id: 'na-2', soort: 'zelf', titel: 'Metro', van: 'A', naar: 'B', prijs: 300, betaald: 0, stand: 'zelf inchecken', signaal: 'vast', past: true, betaling: 'U betaalt onderweg.', bron: BRON('ovlijn', 'V/L') }] }];
  const r = (await wereld([order('or_x', naarPorto(10), { terug: naarHuis(14), terugStatus: 'actief', totaal: 32000, terugTotaal: 12000 })], { kamers: [k], tafels: [t], boekingen: [b] }, heel)).reizen[0];
  assert.deepEqual(r.diensten.filter(d => d.bedrag).map(d => [d.soort, d.bedrag, d.bron]), [['vlucht', 20000, BRON('vluchtorder', 'or_x')], ['vlucht', 12000, BRON('vluchtorder', 'or_x')], ['taxi', 1800, BRON('vervoersopdracht', 'R1')], ['zelf', 300, BRON('ovlijn', 'V/L')], ['verblijf', 30000, BRON('verblijf', k.id)], ['boeking', 2400, BRON('boeking', 'BK1')], ['tafel', 500, BRON('tafel', t.id)]]);
  assert.equal(r.bedrag, 67000); assert.equal(r.betaald, 2400); assert.equal(r.zonderBedrag, 1, 'alleen de rekening van de tafel; lopen kost niets'); assert.equal(r.betalingOnbekend, false);
});
test('een geannuleerde rit kost wat het annuleren kostte, en staat erbij als iets om te regelen', async () => {
  const heel = [{ id: 'hr1', orderId: 'or_x', status: 'geboekt', pastNiet: false, onderdelen: [{ id: 'na-0-t1', soort: 'taxi', titel: 'Taxi', van: 'Veld', naar: 'Hotel', prijs: 750, bron: BRON('vervoersopdracht', 'R1'), betaald: 0, stand: 'geannuleerd', signaal: 'let-op', past: true }] }];
  const r = (await wereld([order('or_x', naarPorto(10))], {}, heel)).reizen[0]; assert.equal(r.bedrag, 20750); assert.equal(van(r, 'taxi')[0].signaal, 'let-op');
});
test('de reis schoof op en de kamer niet: hij blijft in de lijst, met wat er niet past', async () => {
  const later = order('or_x', naarPorto(20), { historie: [{ vertrek: D(10) }, { vertrek: D(20) }] });
  const r = (await wereld([later], { kamers: [kamer('A', 10, 13, 'bevestigd')], tafels: [tafel('B', 11, 'bevestigd')] })).reizen[0];
  assert.match(van(r, 'verblijf')[0].uitleg, /voorbij voordat u er bent/); assert.match(van(r, 'tafel')[0].uitleg, /bent u er nog niet/); assert.deepEqual([r.tel.letOp, r.tel.vast], [2, 1]);
  /* loopt de kamer nog als u landt, dan hoort hij er gewoon bij */
  const net = (await wereld([order('or_y', naarPorto(12), { historie: [{ vertrek: D(10) }, { vertrek: D(12) }] })], { kamers: [kamer('A', 10, 14, 'bevestigd')] })).reizen[0]; assert.deepEqual([van(net, 'verblijf').length, van(net, 'verblijf')[0].signaal], [1, 'vast']);
});
test('midden in de nacht geland: de nacht ervoor hoort bij de reis, en dat weet de order na een verschuiving nog', async () => {
  const nacht = (d, tijd) => { const v = naarPorto(d); v.aankomst = { datum: D(d), tijd }; return v; }, zie = async (o, ...kamers) => van((await wereld([o], { kamers })).reizen[0], 'verblijf').map(d => [d.datum, d.signaal]);
  assert.deepEqual(await zie(order('or_x', nacht(11, '03:00')), kamer('A', 10, 14, 'bevestigd'), kamer('B', 9, 10, 'bevestigd')), [[D(10), 'vast']], 'een nacht eerder hoort er niet bij');
  assert.deepEqual(await zie(order('or_x', nacht(11, '06:00')), kamer('A', 10, 14, 'bevestigd')), [], 'om zes uur geland: de nacht ervoor was u er niet');
  const schoof = historie => order('or_x', naarPorto(13), { historie: historie.concat({ vertrek: D(13), nacht: D(13) }) }); assert.deepEqual(await zie(schoof([{ vertrek: D(11), nacht: D(10) }]), kamer('A', 10, 14, 'bevestigd'), kamer('B', 10, 12, 'bevestigd')), [[D(10), 'vast'], [D(10), 'let-op']]);
  assert.deepEqual(await zie(schoof([{ vertrek: D(11) }]), kamer('A', 11, 14, 'bevestigd')), [[D(11), 'vast']], 'een order van voor deze regel telt gewoon vanaf de vliegdag');
});
test('stelt de zaak een andere tijd voor, dan wacht die op u; is het voorstel verlopen, dan is het een nee', async () => {
  const over = min => ({ tegenvoorstel: { geldigTot: new Date(Date.now() + min * 60000).toISOString() }, gevraagdeTijd: '20:00', tijd: '21:30' }), zie = async (...tafels) => van((await wereld([order('or_x', naarPorto(10))], { tafels })).reizen[0], 'tafel').map(d => [d.datum, d.tijd, d.stand, d.signaal, d.telt]);
  assert.deepEqual(await zie(tafel('A', 11, 'tegenvoorstel', over(5))), [[D(11), '21:30', 'de zaak stelt deze tijd voor', 'wacht', true]]); assert.deepEqual((await zie(tafel('A', 11, 'tegenvoorstel', over(-1))))[0].slice(1), ['20:00', 'de zaak kan niet', 'let-op', false]);
  /* vervangt hij een andere tafel, dan telt er een van de twee */
  const oud = tafel('A', 12, 'bevestigd'); assert.deepEqual((await zie(oud, tafel('B', 12, 'tegenvoorstel', Object.assign({ vervangt: oud.id }, over(5))))).map(d => [d[3], d[4]]), [['vast', true], ['wacht', false]]);
  /* wie er dan ja moet zeggen, en wat nee kost: niets */
  const rijen = async (...tafels) => van((await wereld([order('or_x', naarPorto(10))], { tafels })).reizen[0], 'tafel'), zin = async m => (await rijen(oud, tafel('B', 12, m.status, Object.assign({ vervangt: oud.id }, m)))).find(d => d.uitleg).uitleg;
  assert.equal(await zin(Object.assign({ status: 'tegenvoorstel' }, over(5))), 'Komt in de plaats van Tafel voor 2 bij Zaak A, als u deze tijd aanneemt.'); assert.equal(await zin({ status: 'aangevraagd' }), 'Komt in de plaats van Tafel voor 2 bij Zaak A, zodra de zaak ja zegt.');
  const direct = { perDirect: true, lastMinute: false }; assert.deepEqual([(await rijen(tafel('A', 11, 'tegenvoorstel', Object.assign({}, direct, over(5)))))[0].terug, (await rijen(tafel('A', 11, 'tegenvoorstel', Object.assign({}, direct, over(-1)))))[0].terug, (await rijen(tafel('A', 11, 'bevestigd', direct)))[0].terug],
    ['Annuleren is kosteloos.', 'Annuleren is kosteloos.', 'Annuleren kost een klein bedrag.'], 'ook een verlopen voorstel kost niets');
});
test('een lange reis: alles tot de terugvlucht hoort erbij, ook na veertien dagen, en erna niet', async () => {
  const lang = order('or_x', naarPorto(2), { terug: naarHuis(28), terugStatus: 'actief', totaal: 30000, terugTotaal: 10000 }), kamers = [kamer('A', 2, 20, 'bevestigd'), kamer('B', 20, 28, 'bevestigd')];
  assert.deepEqual(van((await wereld([lang], { kamers, tafels: [tafel('A', 25, 'bevestigd'), tafel('A', 29, 'bevestigd')] })).reizen[0], 'tafel').map(d => d.datum), [D(25)]);
  assert.equal(van((await wereld([lang], { kamers })).reizen[0], 'verblijf').length, 2);
  assert.equal(van((await wereld([order('or_y', naarPorto(2))], { kamers })).reizen[0], 'verblijf').length, 1, 'zonder terugreis kijken we veertien dagen vooruit');
});
test('een kortere terugreis: wat na de nieuwe terugvlucht staat blijft in beeld, met wat er niet past', async () => {
  const kort = historie => order('or_x', naarPorto(2), { terug: naarHuis(20), terugStatus: 'actief', totaal: 30000, terugTotaal: 10000, historie }), bak = { kamers: [kamer('A', 2, 20, 'bevestigd'), kamer('B', 20, 28, 'bevestigd')], tafels: [tafel('A', 25, 'bevestigd')] };
  const zie = async historie => (await wereld([kort(historie)], bak)).reizen[0].diensten.filter(d => ['verblijf', 'tafel'].includes(d.soort)).map(d => [d.titel, d.datum, d.signaal]);
  assert.deepEqual(await zie([{ vertrek: D(2), terug: D(28) }, { vertrek: D(2) }]), [['Kamer', D(2), 'vast'], ['Kamer', D(20), 'let-op'], ['Tafel voor 2', D(25), 'let-op']], 'geboekt tot de 28e, nu de 20e terug');
  assert.deepEqual(await zie([{ vertrek: D(2) }, { vertrek: D(2) }]), [['Kamer', D(2), 'vast'], ['Kamer', D(20), 'let-op']], 'kennen we de eerdere terugreis niet, dan telt de reis van nu');
});
test('twee reizen naar dezelfde stad: een boeking hoort bij de laatste vlucht ervoor', async () => {
  const uit = await wereld([order('or_een', naarPorto(5)), order('or_twee', naarPorto(12))], { kamers: [kamer('A', 5, 8, 'bevestigd'), kamer('B', 12, 15, 'bevestigd')] });
  assert.deepEqual(uit.reizen.map(r => van(r, 'verblijf').map(d => d.datum)), [[D(5)], [D(12)]]);
});
test('een nacht bij de overstap: pas geregeld als de kamer die nacht dekt, en de kamer hoort bij de reis', async () => {
  const over = (nacht, land) => verbinding(deel('H1', 'RTG Airport', 'Lyon', 10, land), deel('H2', 'Lyon', 'Porto', nacht, nacht, { overstap: { plaats: 'Lyon', nacht: true, wissel: null } })), o = order('or_x', over(11, 10));
  const open = async (k, x = o) => (await wereld([x], { kamers: k })).reizen[0], nachten = r => van(r, 'overstap').map(d => [d.titel, d.datum, d.bedrag]);
  assert.deepEqual(nachten(await open([])), [['Nacht in Lyon', D(10), null]]);
  const goed = await open([kamer('L', 10, 11, 'bevestigd')]); assert.deepEqual([nachten(goed), van(goed, 'verblijf').length], [[], 1]);
  assert.equal(nachten(await open([kamer('L', 11, 12, 'bevestigd')])).length, 1, 'een kamer vanaf de dag dat u verder vliegt dekt die nacht niet');
  assert.equal(nachten(await open([kamer('L', 10, 11, 'geweigerd')])).length, 1, 'een nee is geen bed');
  assert.equal(nachten(await open([kamer('A', 10, 11, 'bevestigd')])).length, 1, 'een kamer in een andere stad ook niet');
  /* landen om twee uur 's nachts: de nacht ervoor telt */
  const nachtvlucht = over(11, 11); nachtvlucht.delen[0].aankomst.tijd = '02:00'; nachtvlucht.delen[1].vertrek.tijd = '15:00';
  assert.deepEqual(nachten(await open([], order('or_n', nachtvlucht))), [['Nacht in Lyon', D(10), null]]); nachtvlucht.delen[0].aankomst.tijd = '06:00'; assert.equal(nachten(await open([], order('or_n', nachtvlucht)))[0][1], D(11)); nachtvlucht.delen[0].aankomst = null; assert.equal(nachten(await open([], order('or_n', nachtvlucht)))[0][1], D(11), 'zonder landingstijd de dag van vertrek'); nachtvlucht.delen[0].aankomst = { datum: D(11), tijd: '05:59' }; assert.deepEqual(nachten(await open([kamer('L', 10, 11, 'bevestigd')], order('or_n', nachtvlucht))), []);
  /* een overstap op ons eigen veld: de kamer staat in de stad van de luchthaven */
  const eigen = verbinding(deel('H1', 'Lyon', 'RTG Airport', 10, 10), deel('H2', 'RTG Airport', 'Porto', 11, 11, { overstap: { plaats: 'RTG Airport', nacht: true, wissel: null } }));
  assert.deepEqual(nachten(await open([], order('or_e', eigen))), [['Nacht in Ibiza', D(10), null]]); assert.deepEqual(nachten(await open([kamer('I', 10, 11, 'bevestigd')], order('or_e', eigen))), []);
  /* schoof de overstap een dag, dan staat bij de kamer dat hij niet past */
  const weg = await open([kamer('L', 10, 11, 'bevestigd')], order('or_w', verbinding(deel('H1', 'RTG Airport', 'Lyon', 13, 13), deel('H2', 'Lyon', 'Porto', 14, 14, { overstap: { plaats: 'Lyon', nacht: true, wissel: null } })), { historie: [{ vertrek: D(10) }, { vertrek: D(13) }] }));
  assert.match(van(weg, 'verblijf')[0].uitleg, /niet op de dagen van uw overstap/); assert.equal(nachten(weg).length, 1);
});
test('koos u een rechtstreekse vlucht, dan blijft de kamer bij de oude overstap in beeld', async () => {
  const stop = (plaats, a, b) => ({ plaats, van: D(a), tot: D(b) }), nu = (over, meer) => order('or_x', naarPorto(10), Object.assign({ historie: [{ vertrek: D(10) }, { vertrek: D(10), over }] }, meer));
  const zie = async (orders, ...kamers) => (await wereld(orders, { kamers })).reizen.map(r => van(r, 'verblijf').map(d => [Number(d.datum.slice(8)), d.signaal, d.uitleg, d.telt])), LANGS = 'Uw reis gaat hier niet meer langs.';
  assert.deepEqual(await zie([nu([stop('Lyon', 10, 11)])], kamer('L', 10, 11, 'bevestigd')), [[[10, 'let-op', LANGS, true]]], 'hij kost nog geld, dus hij telt mee'); assert.deepEqual(await zie([nu([])], kamer('L', 10, 11, 'bevestigd')), [[]], 'een kamer in een stad waar deze reis nooit langs ging hoort er niet bij');
  assert.deepEqual(await zie([nu([stop('Lyon', 10, 11)])], kamer('L', 12, 13, 'bevestigd'), kamer('B', 10, 11, 'bevestigd')), [[[10, 'vast', null, true]]], 'andere dagen niet, en de kamer op uw bestemming is gewoon goed');
  assert.deepEqual(await zie([nu([stop('RTG Airport', 9, 10)])], kamer('I', 9, 10, 'bevestigd')), [[[9, 'let-op', LANGS, true]]], 'een luchthaven staat in haar stad');
  /* gaat een andere reis daar wel heen, dan hoort de kamer bij die */
  assert.deepEqual(await zie([nu([stop('Lyon', 10, 11)]), order('or_lyon', verbinding(deel('L9', 'RTG Airport', 'Lyon', 9, 9)))], kamer('L', 10, 11, 'bevestigd')), [[], [[10, 'vast', null, true]]]);
  /* de terugreis ging er langs, op een dag na uw nieuwe terugreis: ook dan */
  const kort = { terug: naarHuis(13), terugStatus: 'actief' }; assert.deepEqual(await zie([nu([stop('Lyon', 21, 22)], kort)], kamer('L', 21, 22, 'bevestigd')), [[[21, 'let-op', LANGS, true]]]);
});
test('na de terugvlucht past het niet meer, en een kapotte bron heet zo', async () => {
  const o = order('or_x', naarPorto(10), { terug: naarHuis(13), terugStatus: 'actief', historie: [{ vertrek: D(10) }, { vertrek: D(16) }, { vertrek: D(13) }] });
  assert.match(van((await wereld([o], { tafels: [tafel('A', 15, 'bevestigd')] })).reizen[0], 'tafel')[0].uitleg, /al vertrokken/);
  const kern = { db: { data: { suppliers: [] } }, lucht: { mijnOrders: async () => ({ orders: [o] }) }, mijnVerblijven() { throw new Error('stuk'); } };
  assert.deepEqual((await maakReisoverzicht({ kern }).reisoverzicht({ key: 'lid' })).stil, ['verblijven', 'tafels', 'boekingen', 'vervoer']);
});
/* Wat er per regel staat: wie, wat, hoe het ervoor staat, wat u betaalt en wat u terugkrijgt. */
test('per soort boeking: de naam, de stand, de betaling en wat annuleren kost', async () => {
  const boeking = meer => Object.assign({ ref: 'BK' + (++teller), supplierCode: 'A', supplierName: 'Zaak A', status: 'bevestigd', price: 10 }, meer);
  const r = (await wereld([order('or_x', naarPorto(10))], {
    kamers: [kamer('A', 10, 12, 'aangevraagd')], tafels: [tafel('A', 11, 'aangevraagd'), tafel('A', 12, 'bevestigd', { personen: 4, perDirect: true, lastMinute: false }), tafel('A', 13, 'bevestigd', { perDirect: true, lastMinute: true }), tafel('A', 14, 'wacht-op-betaling', { aanbetalingCenten: 500, aanbetaling: { centen: 500, stand: 'wacht', terugCenten: 0, uitleg: 'Nog niet betaald.' }, perDirect: true })],
    avonden: [{ id: 'e1', name: 'Nacht', date: D(15), time: '23:00', price: 15, guests: [{ key: 'ander', qty: 9 }, { key: 'lid', qty: 2 }] }, { id: 'e2', name: 'Vraag', date: D(16), guests: [{ key: 'lid', qty: 1 }] }, { id: 'e3', name: 'Vrij', date: D(17), price: 0, guests: [{ key: 'lid', qty: 1 }] }, { id: 'e4', name: 'Zonder u', date: D(17), guests: [{ key: 'ander', qty: 1 }] }],
    boekingen: [boeking({ activiteitNaam: 'Museum', service: { name: 'Rondleiding' }, datum: D(18), van: D(1), tijd: '14:00', tot: D(19), betaalMoment: 'achteraf' }), boeking({ service: { name: 'Auto' }, van: D(19), price: null }), boeking({ wanneer: D(20) + 'T09:30:00Z', paid: true }), boeking({ status: 'verlopen', datum: D(18) }), boeking({ status: 'bevestigd' })] })).reizen[0];
  assert.deepEqual(r.diensten.slice(1).map(d => [d.titel, d.datum, d.tijd || null, d.tot || null, d.stand, d.signaal, d.bedrag, d.betaald || 0]), [
    ['Kamer', D(10), null, D(12), 'wacht op de zaak', 'wacht', 20000, 0], ['Tafel voor 2', D(11), '20:00', null, 'wacht op de zaak', 'wacht', null, 0], ['Tafel voor 4', D(12), '20:00', null, 'bevestigd', 'vast', null, 0], ['Tafel voor 2', D(13), '20:00', null, 'bevestigd', 'vast', null, 0], ['Tafel voor 2', D(14), '20:00', null, 'wacht op uw betaling', 'wacht', 500, 0],
    ['Nacht', D(15), '23:00', null, 'op de gastenlijst', 'vast', 3000, 0], ['Vraag', D(16), null, null, 'op de gastenlijst', 'vast', null, 0], ['Vrij', D(17), null, null, 'op de gastenlijst', 'vast', 0, 0], ['Museum', D(18), '14:00', D(19), 'bevestigd', 'vast', 1000, 0], ['Auto', D(19), null, null, 'bevestigd', 'vast', null, 0], ['Boeking', D(20), '09:30', null, 'bevestigd', 'vast', 1000, 1000]]);
  assert.deepEqual(r.diensten.slice(1).map(d => d.betaling), ['U betaalt het hotel bij vertrek.', 'U betaalt in de zaak.', 'U betaalt in de zaak.', 'U betaalt in de zaak.', 'Dit betaalt u vooraf; het gaat van uw rekening af. De rest betaalt u in de zaak.', 'U betaalt bij de deur.', 'Vraag de zaak wat de toegang kost.', 'De toegang is gratis.', 'U betaalt achteraf aan de zaak.', 'Deze zaak wil vooraf betaling.', 'Deze zaak wil vooraf betaling.']);
  assert.deepEqual(van(r, 'tafel').map(d => d.terug), ['Annuleren is kosteloos.', 'Annuleren kost een klein bedrag.', 'Annuleren is kosteloos.', 'Nog niet betaald.']);
  assert.deepEqual([r.tel, r.reisnummer, r.bestemming, r.datum, r.heel], [{ vast: 9, wacht: 3, letOp: 0, zelf: 0 }, 'RTG-R-X', 'Porto', D(10), null]); assert.ok(r.diensten.every(d => d.anders.length === 0 && d.code === undefined && d.status === undefined), 'wat het scherm niet nodig heeft, gaat er niet heen');
});
test('de vlucht zelf: een trein heet geen vlucht, en een vertraagde of geschrapte richting vraagt aandacht', async () => {
  const trein = verbinding(deel('IC1', 'RTG Airport', 'Porto', 10, 10, { wijze: 'trein' })), lucht = verbinding(deel('H1', 'RTG Airport', 'Porto', 10, 10, { wijze: 'vlucht' })), mix = verbinding(deel('H1', 'RTG Airport', 'Lyon', 10, 10), deel('IC1', 'Lyon', 'Porto', 10, 10, { wijze: 'trein', overstap: { plaats: 'Lyon', nacht: false, wissel: null } }));
  const kop = async (heen, meer) => van((await wereld([order('or_x', heen, meer)])).reizen[0], 'vlucht').map(d => [d.titel, d.wie, d.stand, d.signaal, d.bedrag, d.tijd]);
  assert.deepEqual(await kop(trein), [['Reis IC1 naar Porto', 'De vervoerder', 'staat in RTG', 'vast', 20000, '10:00']]); assert.deepEqual((await kop(mix))[0].slice(0, 2), ['Reis H1 + IC1 naar Porto', 'De vervoerder']); assert.deepEqual((await kop(lucht))[0].slice(0, 2), ['Vlucht H1 naar Porto', 'De airline']);
  assert.deepEqual(await kop(lucht, { status: 'overstap-gemist', terug: naarHuis(14), terugStatus: 'vlucht-vervallen', totaal: 30000, terugTotaal: 9000 }), [['Vlucht H1 naar Porto', 'De airline', 'overstap wordt te kort', 'let-op', 21000, '10:00'], ['Terug met T14 naar RTG Airport', 'De airline', 'gaat niet door', 'let-op', 9000, '10:00']]);
  /* een order van een oude vlucht zonder delen staat er gewoon in */
  assert.deepEqual((await kop(lucht, { heen: null })).map(x => x.slice(0, 2)), [['Vlucht H1 naar Porto', 'De airline']]);
  assert.deepEqual((await wereld([order('or_a', lucht, { status: 'geannuleerd' }), order('or_b', lucht, { vlucht: null }), order('or_c', lucht)])).reizen.map(r => r.orderId), ['or_c']);
});
test('bij welke reis een boeking hoort: eerst de overstap op die dagen, dan de laatste vlucht ernaartoe, en een andere stad nergens', async () => {
  const lyon = (id, a, b, meer) => order(id, verbinding(deel('H1', 'RTG Airport', 'Lyon', a, a), deel('H2', 'Lyon', 'Porto', b, b, { overstap: { plaats: 'Lyon', nacht: true, wissel: null } })), meer), naarLyon = d => order('or_lyon', verbinding(deel('L' + d, 'RTG Airport', 'Lyon', d, d)));
  const bij = async (orders, wat) => (await wereld(orders, wat)).reizen.map(r => r.diensten.filter(d => ['verblijf', 'tafel'].includes(d.soort)).map(d => Number(d.datum.slice(8)))), twee = [naarLyon(5), lyon('or_over', 10, 12)];
  assert.deepEqual(await bij(twee, { tafels: [9, 10, 11, 12, 13].map(d => tafel('L', d, 'bevestigd')) }), [[9, 13], [10, 11, 12]]);
  assert.deepEqual(await bij([lyon('or_over', 10, 12)], { kamers: [kamer('I', 10, 12, 'bevestigd')], tafels: [tafel('L', 14, 'bevestigd'), tafel('L', 9, 'bevestigd'), tafel('I', 11, 'bevestigd')] }), [[14]], 'in de overstapstad en tijdens de reis: hier; ervoor, of in een stad waar u niet komt: nergens');
  /* de tweede reis ging eerder ook op dag vier; de boeking van dag vijf hoort bij de vlucht van dag vijf */
  const schoof = [order('or_twee', naarPorto(12), { historie: [{ vertrek: D(4) }, { vertrek: D(12) }] }), order('or_een', naarPorto(5))]; assert.deepEqual(await bij(schoof, { tafels: [4, 5, 12].map(d => tafel('A', d, 'bevestigd')) }), [[4, 12], [5]]);
  const heenEnTerug = order('or_x', naarPorto(10), { terug: naarHuis(13), terugStatus: 'actief' }); assert.deepEqual(await bij([heenEnTerug], { tafels: [9, 10, 13, 14].map(d => tafel('A', d, 'bevestigd')) }), [[10, 13]], 'van de vliegdag tot en met de terugreis');
  assert.deepEqual(await bij([order('or_x', naarPorto(10))], { tafels: [24, 25].map(d => tafel('A', d, 'bevestigd')) }), [[24]]);
});
test('past het nog: op de dag zelf wel, en een landing voor zes uur telt bij de nacht ervoor', async () => {
  const land = (tijd, meer) => { const v = verbinding(deel('H1', 'RTG Airport', 'Porto', 10, 11)); v.aankomst = tijd ? { datum: D(11), tijd } : null; return order('or_x', v, Object.assign({ historie: [{ vertrek: D(8) }] }, meer)); };
  const zin = async (o, wat) => (await wereld([o], wat)).reizen[0].diensten.filter(d => ['verblijf', 'tafel'].includes(d.soort)).map(d => [d.signaal, d.uitleg]), VAST = ['vast', null], VOORBIJ = ['let-op', 'Dit verblijf is voorbij voordat u er bent.'], NOG = ['let-op', 'Op deze dag bent u er nog niet.'], AL = ['let-op', 'Op deze dag bent u al vertrokken.'], k = (a, b) => ({ kamers: [kamer('A', a, b, 'bevestigd')] });
  assert.deepEqual([await zin(land('05:59'), k(9, 11)), await zin(land('05:59'), k(9, 10)), await zin(land('06:00'), k(9, 11)), await zin(land('06:00'), k(9, 12))], [[VAST], [VOORBIJ], [VOORBIJ], [VAST]]);
  const zonder = land(null); assert.deepEqual([await zin(zonder, k(9, 11)), await zin(zonder, k(9, 12))], [[VAST], [VAST]]); zonder.vlucht.landt = D(11); assert.deepEqual(await zin(zonder, k(9, 11)), [VOORBIJ]); zonder.vlucht.landt = null; assert.deepEqual([await zin(zonder, k(9, 11)), await zin(zonder, k(9, 10))], [[VAST], [VOORBIJ]]);
  const t = (...d) => ({ tafels: d.map(x => tafel('A', x, 'bevestigd')) }), terug = land('12:00', { terug: naarHuis(13), terugStatus: 'actief', historie: [{ vertrek: D(8) }, { vertrek: D(16) }] }); assert.deepEqual(await zin(terug, t(9, 10, 13, 14)), [NOG, VAST, VAST, AL]); assert.deepEqual([await zin(terug, k(12, 15)), await zin(terug, k(13, 15))], [[VAST], [AL]], 'een kamer vanaf de dag dat u weggaat is geen nacht');
  const over = order('or_o', verbinding(deel('H1', 'RTG Airport', 'Lyon', 10, 10), deel('H2', 'Lyon', 'Porto', 12, 12, { overstap: { plaats: 'Lyon', nacht: true, wissel: null } })), { historie: [{ vertrek: D(8) }] }), MIS = ['let-op', 'Dit valt niet op de dagen van uw overstap.'];
  assert.deepEqual(await zin(over, { tafels: [9, 10, 12, 13].map(d => tafel('L', d, 'bevestigd')), kamers: [kamer('L', 9, 10, 'bevestigd'), kamer('L', 8, 9, 'bevestigd'), kamer('L', 10, 12, 'bevestigd')] }), [MIS, VAST, MIS, VAST, VAST, VAST, MIS], 'op volgorde van dag: 8, 9, 9, 10, 10, 12 en 13');
  const lyon = (a, b, van, naar) => verbinding(deel('H1', van, 'Lyon', a, a), deel('H2', 'Lyon', naar, b, b, { overstap: { plaats: 'Lyon', nacht: true, wissel: null } })); assert.deepEqual(await zin(order('or_2', lyon(10, 11, 'RTG Airport', 'Porto'), { terug: lyon(20, 21, 'Porto', 'RTG Airport'), terugStatus: 'actief' }), { kamers: [kamer('L', 10, 11, 'bevestigd'), kamer('L', 20, 21, 'bevestigd')] }), [VAST, VAST], 'heen en terug over dezelfde stad');
});
test('een nee: blijft staan met wat er wel kan, tot er voor die dag iets anders is', async () => {
  const gevraagd = [], herstel = naam => ({ anders: (key, id) => { gevraagd.push([naam, key, id]); return [{ keuze: naam }]; } }), meer = lijst => ({ verblijfHerstel: herstel('kamer'), ervaringLid: { mijnReserveringen: () => lijst, tafelHerstel: herstel('tafel') } }), o = [order('or_x', naarPorto(10))];
  const nee = [kamer('A', 10, 12, 'geweigerd')], tafelNee = tafel('B', 11, 'geweigerd'), uit = async (kamers, tafels) => (await wereld(o, { kamers }, [], meer(tafels))).reizen[0].diensten.slice(1).map(d => [d.soort, d.signaal, d.telt, d.anders.map(a => a.keuze).join()]);
  assert.deepEqual(await uit(nee, [tafelNee, tafel('A', 12, 'bevestigd')]), [['verblijf', 'let-op', false, 'kamer'], ['tafel', 'let-op', false, 'tafel'], ['tafel', 'vast', true, '']]); assert.deepEqual(gevraagd, [['kamer', 'lid', nee[0].id], ['tafel', 'lid', tafelNee.id]], 'alleen bij een nee');
  const N = ['tafel', 'let-op', false, 'tafel'], goed = ['tafel', 'vast', true, ''];
  assert.deepEqual(await uit([], [tafelNee, tafel('A', 11, 'bevestigd')]), [goed], 'er is iets anders voor die dag'); assert.deepEqual(await uit([], [tafelNee, tafel('A', 11, 'geannuleerd')]), [N], 'wat zelf wegviel is geen oplossing'); assert.deepEqual(await uit([], [tafelNee, tafel('A', 11, 'geweigerd')]), [N, N], 'twee keer nee ook niet');
  assert.deepEqual((await uit([kamer('A', 11, 12, 'bevestigd')], [tafelNee])).map(x => x[0]), ['verblijf', 'tafel'], 'een kamer lost een tafel niet op'); assert.deepEqual(await uit([], [Object.assign({}, tafelNee, { vervangt: 'oud' })]), [], 'RTG zocht zelf al verder');
  /* een bron die stukgaat geeft geen alternatieven, en laat de rest staan */
  const stuk = (await wereld(o, { kamers: nee }, [], { verblijfHerstel: { anders() { throw new Error('stuk'); } } })).reizen[0]; assert.deepEqual(van(stuk, 'verblijf').map(d => d.anders), [[]]);
});
test('een nee op een dag dat u er niet bent krijgt geen aanbod, en is weg zodra er iets voor in de plaats komt', async () => {
  const anders = { anders: () => [{ keuze: 'X' }] }, zie = async (kamers, tafels) => { const r = (await wereld([order('or_x', naarPorto(12), { historie: [{ vertrek: D(10) }, { vertrek: D(12) }] })], { kamers }, [], { verblijfHerstel: anders, ervaringLid: { mijnReserveringen: () => tafels, tafelHerstel: anders } })).reizen[0]; return [r.bedrag, r.diensten.slice(1).map(d => [d.soort, d.datum, d.uitleg, d.telt, d.anders.length])]; };
  assert.deepEqual(await zie([kamer('A', 10, 12, 'geweigerd')], [tafel('B', 10, 'geweigerd'), tafel('B', 13, 'geweigerd')]), [20000, [['verblijf', D(10), 'Dit verblijf is voorbij voordat u er bent.', false, 0], ['tafel', D(10), 'Op deze dag bent u er nog niet.', false, 0], ['tafel', D(13), null, false, 1]]], 'alleen waar u dan kunt zijn');
  /* de zaak zegt nee tegen de oude aanvraag terwijl de vervangende al loopt: dan telt die */
  const k = kamer('A', 10, 13, 'geweigerd'), t = tafel('B', 10, 'geweigerd'); assert.deepEqual(await zie([k, kamer('B', 12, 15, 'aangevraagd', { vervangt: k.id })], [t, tafel('A', 12, 'bevestigd', { vervangt: t.id })]), [50000, [['verblijf', D(12), null, true, 0], ['tafel', D(12), null, true, 0]]]);
  assert.equal((await zie([k, kamer('B', 12, 15, 'geweigerd', { vervangt: k.id })], []))[1].length, 1, 'zei die ook nee, dan staat het nee er weer');
});
test('het vervoer: van waar naar waar, wat niet past, en een overstap naar een andere luchthaven', async () => {
  const deelVan = (id, meer) => Object.assign({ id, soort: 'taxi', titel: 'Taxi', van: 'Veld', naar: 'Hotel', prijs: 1800, bron: BRON('vervoersopdracht', id), betaald: 0, stand: 'zoekt een chauffeur', signaal: 'wacht', past: true, vertrekAt: 'T', betaling: 'U betaalt na de rit.', terug: 'Kosteloos.', uitleg: 'Zin.', code: 'A', wie: 'Zoals de rit hem noemt' }, meer);
  const heel = (status, onderdelen, orderId = 'or_x') => ({ id: 'hr-' + status, orderId, titel: 'Hele reis', uitleg: 'Niet gelukt.', status, pastNiet: true, onderdelen }), o = order('or_x', naarPorto(10));
  const uit = await wereld([o], {}, [heel('mislukt', [deelVan('x')]), heel('geboekt', [deelVan('ander')], 'or_ander'), heel('geboekt', [{ id: 'v', soort: 'vlucht' }, deelVan('a'), deelVan('b', { past: false, van: null, code: null, wie: 'Eigen chauffeur', betaling: null, terug: null, uitleg: null, vertrekAt: null }), deelVan('c', { soort: 'zelf', titel: 'Bus', prijs: null, betaling: null, code: null, wie: null, bron: null, betaald: null })])]);
  const r = uit.reizen[0]; assert.equal(uit.ok, true); assert.deepEqual(r.heel, { id: 'hr-geboekt', pastNiet: true }); assert.deepEqual(uit.open, [{ id: 'hr-mislukt', titel: 'Hele reis', uitleg: 'Niet gelukt.', pastNiet: true }]);
  assert.deepEqual(r.diensten.slice(1).map(d => [d.id, d.titel, d.at, d.signaal, d.wie, d.bedrag, d.bron, d.betaling, d.terug, d.uitleg]), [['a', 'Taxi · Veld → Hotel', 'T', 'wacht', 'Zaak A', 1800, BRON('vervoersopdracht', 'a'), 'U betaalt na de rit.', 'Kosteloos.', 'Zin.'], ['b', 'Taxi', null, 'let-op', 'Eigen chauffeur', 1800, BRON('vervoersopdracht', 'b'), null, null, null], ['c', 'Bus · Veld → Hotel', 'T', 'wacht', null, 0, null, null, 'Kosteloos.', 'Zin.']]);
  assert.equal(r.betalingOnbekend, true, 'van een dienst weten we niet of hij betaald is, en dat staat erbij'); assert.equal(r.betaald, 0);
  const wissel = { van: 'Lyon Noord', naar: 'Lyon Zuid' }, vb = verbinding(deel('H1', 'RTG Airport', 'Lyon', 10, 10), deel('H2', 'Lyon', 'Porto', 11, 11, { overstap: { plaats: 'Lyon', nacht: false, wissel } })), merk = 'Lyon|Lyon Noord|Lyon Zuid';
  const over = async (delen, x) => van((await wereld([order('or_x', vb, x)], {}, delen ? [heel('geboekt', delen)] : [])).reizen[0], 'overstap').map(d => [d.titel, d.datum, d.stand, d.betaling]), open = ['Van Lyon Noord naar Lyon Zuid', D(11), 'niet via RTG geregeld', 'Dit vervoer regelt u zelf.'];
  assert.deepEqual(await over(null), [open]); assert.deepEqual(await over([deelVan('w', { wissel: merk }), deelVan('a')]), []); assert.deepEqual(await over([deelVan('w', { wissel: merk, stand: 'geannuleerd' })]), [open], 'een geannuleerde rit brengt u nergens'); assert.deepEqual(await over([deelVan('w', { wissel: 'Lyon|Lyon Zuid|Lyon Noord' })]), [open], 'de andere kant op is een andere rit');
  /* op de terugweg rijdt er niets mee met de hele reis: dat staat er dan ook bij */
  assert.deepEqual((await over([deelVan('w', { wissel: merk })], { terug: Object.assign({}, vb, { naar: 'RTG Airport' }), terugStatus: 'actief' })).length, 1);
});
