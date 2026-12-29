/* DE RANDEN VAN HET ECHTE AANBOD (kern/bestemmingsaanbod.js). Een lid mag hier
   nooit iets zien dat er voor hem niet is: deze tabellen leggen per soort vast
   op welke dag, op welk uur en voor hoeveel mensen het nog net kan.
   test/bestemmingsaanbod.test.js bewijst de gewone weg.
   Draai los: node --test test/bestemmingsaanbod-grenzen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakBestemmingsaanbod } = require('../server/kern/bestemmingsaanbod');
const tz = require('../server/kern/tijdzone');

const vandaag = tz.datumIn(), dag = n => tz.plusDagen(vandaag, n), LID = { key: 'lid', leeftijd: 30 };
const zaak = (type, meer) => Object.assign({ code: type.toUpperCase(), name: 'Zaak ' + type, type, city: 'Porto' }, meer);
function kernMet(zaken, meer) {
  return Object.assign({ db: { data: { suppliers: [].concat(zaken) }, capsVan: s => s.caps }, transactiesLid: { boekingenVanZaak: () => [] }, leeftijdVan: x => x, geborenVan: s => s.leeftijd, salonZichtbaar: () => true, optieAan: (s, o) => !!(s.opties || ['events']).includes(o),
    verblijfVrij: () => true, ticketsVoorSlot: () => [], vakwerk: { slots: () => ({ tijden: ['11:00'] }) }, foodcourt: { isEetgelegenheid: () => true, tijden: () => ({ slots: [{ tijd: '20:00', vol: false }] }) } }, meer);
}
const WENS = { stad: 'Porto', van: dag(5), tot: dag(7), personen: 2 };
const doe = (zaken, w, meer, sess) => maakBestemmingsaanbod({ kern: kernMet(zaken, meer) }).bestemmingsaanbod(sess || LID, Object.assign({}, WENS, w));
const rijen = (...a) => { const r = doe(...a); assert.equal(r.ok, true, r.error); return r.soorten.flatMap(s => s.items); };
const titels = (...a) => rijen(...a).map(x => x.titel);

test('de dagen en het aantal mensen waarmee u mag zoeken', () => {
  const stand = w => { const r = doe([], w); return r.ok ? [r.van, r.tot, r.personen] : r.error; }, DAGEN = 'Geef een plaats en dagen vanaf vandaag.', MENSEN = 'Kies 1 tot 10 personen.';
  assert.deepEqual([stand({ van: dag(0), tot: dag(0) }), stand({ van: dag(-3), tot: dag(0) }), stand({ van: dag(-3), tot: dag(-1) }), stand({ van: dag(5), tot: dag(4) })], [[dag(0), dag(0), 2], [dag(0), dag(0), 2], DAGEN, DAGEN]);
  assert.deepEqual([stand({ van: dag(5), tot: 'x' }), stand({ van: dag(5), tot: undefined }), stand({ van: '2099-02-31x' }), stand({ van: '2099-13-01', tot: '2099-13-02' }), stand({ van: undefined }), stand({ stad: ' ' })], [[dag(5), dag(5), 2], [dag(5), dag(5), 2], DAGEN, DAGEN, DAGEN, DAGEN]);
  assert.deepEqual([0, 1, 10, 11, 1.5, -1, 'x', undefined].map(personen => { const r = stand({ personen }); return Array.isArray(r) ? r[2] : r; }), [1, 1, 10, MENSEN, MENSEN, MENSEN, 1, 1]);
  /* veertien dagen is het langste; vijftien wordt veertien */
  assert.deepEqual([stand({ tot: dag(19) })[1], stand({ tot: dag(20) })[1], stand({ tot: dag(18) })[1]], [dag(19), dag(19), dag(18)]); assert.equal(doe([], { stad: 'Pôrto ' }).stad, 'Pôrto ');
});
test('welke zaken meetellen: zichtbaar, open voor bestellingen en in deze stad', () => {
  const huis = meer => zaak('hotel', Object.assign({ rooms: [{ id: 'k', name: 'Kamer', price: 100, available: true }] }, meer));
  assert.deepEqual([huis(), huis({ city: ' PÔRTO ' }), huis({ city: 'Rome' }), huis({ city: undefined }), huis({ mall: { verborgen: true } }), huis({ mall: {} }), huis({ settings: { ordersOpen: false } }), huis({ settings: { ordersOpen: true } }), huis({ settings: {} })].map(z => titels(z).length), [1, 1, 0, 0, 0, 1, 0, 1, 1]);
  assert.equal(titels(huis(), {}, { salonZichtbaar: () => false }).length, 0); assert.deepEqual(doe([], {}, { db: { data: {}, capsVan: () => null } }).soorten, []);
});
test('slapen: alleen in een slaaphuis, alleen met een nacht, en de prijs van alle nachten', () => {
  const huis = zaak('hotel', { rooms: [{ id: 'a', name: 'Duur', price: 100.5, available: true }, { id: 'b', name: 'Goedkoop', price: 80, available: true }, { id: 'c', name: 'Midden', price: 90, available: true }] }), vraagt = []; const r = doe(huis, {}, { verblijfVrij: (...a) => { vraagt.push(a); return true; } }).soorten[0];
  assert.deepEqual(r.items[0], { soort: 'verblijf', code: 'HOTEL', zaak: 'Zaak hotel', bron: 'aanbod:HOTEL', id: 'b', titel: 'Goedkoop', datum: dag(5), tot: dag(7), tijden: [], prijs: 16000, regel: 'vraag', link: '/apps/hotels.html' }); assert.deepEqual([r.items.map(x => x.prijs), r.label, r.aantal], [[16000, 18000, 20100], 'Slapen', 3]); assert.deepEqual(vraagt[0], ['HOTEL', 'a', dag(5), dag(7)]);
  assert.deepEqual(titels(huis, { tot: dag(5) }), []); assert.deepEqual(titels(huis, { tot: dag(6) }).length, 3); assert.deepEqual(titels(zaak('zorg', { rooms: huis.rooms })), []); assert.deepEqual(titels(zaak('hotel')), []);
  const veel = zaak('hotel', { rooms: Array.from({ length: 9 }, (_, i) => ({ id: 'k' + i, name: 'K' + i, price: 90 - i, available: true })) }), v = doe(veel).soorten[0]; assert.deepEqual([v.aantal, v.items.length, v.items[0].titel, v.items[5].titel], [9, 6, 'K8', 'K3'], 'de zes goedkoopste, en hoeveel het er zijn');
});
test('uit eten: de eerste dag met plaats, op een uur dat u er bent', () => {
  const eten = zaak('restaurant', { tables: [{ seats: 4 }] }), per = tijden => ({ foodcourt: { isEetgelegenheid: s => !s.geenEten, tijden: (c, d, n) => ({ slots: (tijden[d] || []).map(tijd => ({ tijd, vol: n > 4 })) }) } }), kijk = (t, w) => rijen(eten, w, per(t)).map(x => [x.datum, x.tijden]);
  assert.deepEqual(rijen(eten, {}, per({ [dag(6)]: ['19:00', '20:00'] })), [{ soort: 'tafel', code: 'RESTAURANT', zaak: 'Zaak restaurant', bron: 'aanbod:RESTAURANT', id: 'RESTAURANT', titel: 'Tafel voor 2', prijs: null, regel: 'vraag', link: '/apps/foodcourt.html', datum: dag(6), tijden: ['19:00', '20:00'] }]);
  assert.deepEqual(kijk({ [dag(7)]: ['20:00'] }), [[dag(7), ['20:00']]], 'de laatste dag telt mee'); assert.deepEqual(kijk({ [dag(8)]: ['20:00'] }), []); assert.deepEqual(kijk({ [dag(4)]: ['20:00'] }), []);
  /* een uur na de landing, en tot twee uur voor het vertrek */
  const T = { [dag(5)]: ['20:29', '20:30'], [dag(7)]: ['06:59', '07:00'] }; assert.deepEqual(kijk(T, { geland: dag(5) + ' 19:30' }), [[dag(5), ['20:30']]]); assert.deepEqual(kijk(T, { geland: dag(5) + ' 19:31', weg: dag(7) + ' 09:00' }), [[dag(7), ['06:59']]]); assert.deepEqual(kijk(T, { geland: dag(5) + ' 19:31', weg: dag(7) + ' 08:59' }), []);
  assert.deepEqual(kijk({ [dag(6)]: ['00:29', '00:30'] }, { geland: dag(5) + ' 23:30' }), [[dag(6), ['00:30']]], 'over middernacht'); assert.deepEqual(kijk({ [dag(6)]: ['23:14', '23:15'] }, { weg: dag(7) + ' 01:15' }), [[dag(6), ['23:14']]]);
  for (const geland of ['2099-13-01 10:00', '2099-02-10 24:00', dag(5) + 'T19:30', 5]) assert.deepEqual(kijk(T, { geland })[0], [dag(5), ['20:29', '20:30']], 'geen echt moment telt niet: ' + geland);
  assert.deepEqual(kijk({ [dag(5)]: ['20:00'] }, { personen: 5 }), []); assert.deepEqual(titels(Object.assign({}, eten, { geenEten: true }), {}, per({ [dag(5)]: ['20:00'] })), []); assert.deepEqual(titels(zaak('restaurant', { tables: [] })), []); assert.deepEqual(titels(eten, {}, { foodcourt: { isEetgelegenheid: () => true, tijden: () => ({}) } }), []);
});
test('uitgaan: een avond die de club zelf plaatste, met plek voor iedereen en nog niet begonnen', () => {
  const avond = m => Object.assign({ id: 'e', name: 'Nacht', published: true, date: dag(6), time: '23:00', capacity: 10, price: 12.5 }, m), club = (m, z) => zaak('club', Object.assign({ events: [avond(m)] }, z)), kan = (m, w, z, s) => rijen(club(m, z), w, {}, s).length;
  assert.deepEqual(rijen(club()), [{ soort: 'club', code: 'CLUB', zaak: 'Zaak club', bron: 'aanbod:CLUB', id: 'e', titel: 'Nacht', datum: dag(6), tijden: ['23:00'], prijs: 2500, regel: 'vraag', link: '/apps/uitgaan.html' }]);
  assert.deepEqual([4, 5, 7, 8].map(d => kan({ date: dag(d) })), [0, 1, 1, 0]); assert.deepEqual([[8, 0], [8, 1], [9, 0]].map(([qty, over]) => kan({ guests: [{ key: 'a', qty: qty - over }, { key: 'b', qty: over }] })), [1, 1, 0]); assert.equal(kan({ capacity: undefined }), 0); assert.equal(kan({ guests: [{ key: 'a' }] }), 1);
  assert.equal(kan({ guests: [{ key: 'lid', qty: 1 }] }), 0, 'u staat al op de lijst'); assert.equal(kan({ published: false }), 0); assert.equal(kan({ voorbeeld: true }), 0); assert.equal(kan({}, {}, { opties: [] }), 0, 'uitgaan staat uit bij deze zaak'); assert.equal(kan({}, {}, { events: undefined }), 0);
  assert.deepEqual([17, 18, null, undefined].map(leeftijd => kan({}, {}, {}, { key: 'x', leeftijd })), [0, 1, 0, 0]); assert.deepEqual(['bar', 'beachclub', 'restaurant'].map(type => titels(Object.assign(club(), { type, tables: [] })).length), [1, 1, 0]);
  assert.deepEqual([dag(6) + ' 22:00', dag(6) + ' 22:01'].map(geland => kan({}, { geland })), [1, 0]); assert.deepEqual([dag(6), dag(7)].map(d => kan({ time: undefined, date: dag(6) }, { geland: d + ' 23:30' })), [1, 0], 'een avond zonder uur telt per dag');
  const gratis = rijen(club({ price: 0, time: null }))[0]; assert.deepEqual([gratis.prijs, gratis.tijden], [null, []]); assert.deepEqual([8, 9].map(personen => rijen(club(), { personen })[0].regel), ['vraag', 'open'], 'een grote groep regelt de club zelf');
});
test('vip-shopping en wellness: een dienst die de zaak zelf aanbiedt, en betalen waar dat hoort', () => {
  const dienst = [{ id: 's', name: 'Privé shoppen', price: 49.99 }, { id: 'p', name: 'Tas', soort: 'product', price: 5 }], mode = m => zaak('modehuis', Object.assign({ caps: ['retail', 'services'], services: dienst }, m));
  assert.deepEqual(rijen(mode()), [{ soort: 'shopping', code: 'MODEHUIS', zaak: 'Zaak modehuis', bron: 'aanbod:MODEHUIS', id: 's', titel: 'Privé shoppen', prijs: 4999, regel: 'vraag', link: '/apps/mall.html', datum: dag(5), tijden: ['11:00'] }]);
  assert.deepEqual([['retail'], ['services'], null].map(caps => titels(mode({ caps })).length), [0, 0, 0]); assert.equal(rijen(mode({ opties: ['betaalVooraf'] }))[0].regel, 'open'); assert.deepEqual([17, 18, null].map(leeftijd => rijen(mode(), {}, {}, { key: 'x', leeftijd })[0].regel), ['open', 'vraag', 'open'], 'onder de 18 betaalt u vooraf, in de app van de zaak');
  assert.deepEqual(rijen(zaak('wellness', { services: dienst })).map(x => [x.soort, x.titel]), [['wellness', 'Privé shoppen']]); assert.deepEqual(titels(zaak('vakwerk', { caps: ['services'], services: dienst })), []); assert.deepEqual(titels(zaak('wellness')), []); assert.deepEqual(titels(mode(), {}, { vakwerk: { slots: () => ({}) } }), [], 'geen tijdvak, geen aanbod');
});
test('activiteiten: een tijdvak met plek voor iedereen, en niet op een dag dat het dicht is', () => {
  const act = m => zaak('museum', { caps: ['tickets'], activiteiten: [Object.assign({ id: 'm', name: 'Museum', prijs: 12.25, capaciteit: 10, tijden: ['10:00', '14:00'] }, m)] }), bezet = n => ({ ticketsVoorSlot: (c, a, d, t) => (t === '10:00' ? [{ personen: n - 1 }, {}] : []) });
  assert.deepEqual(rijen(act()), [{ soort: 'activiteit', code: 'MUSEUM', zaak: 'Zaak museum', bron: 'aanbod:MUSEUM', id: 'm', titel: 'Museum', prijs: 2450, regel: 'open', link: '/apps/mall.html', datum: dag(5), tijden: ['10:00', '14:00'] }]);
  assert.deepEqual([8, 9].map(n => rijen(act(), {}, bezet(n))[0].tijden), [['10:00', '14:00'], ['14:00']], 'acht bezet en twee erbij is precies vol'); assert.deepEqual(titels(act({ capaciteit: 1 })), []); assert.deepEqual(titels(act({ tijden: undefined })), []); assert.deepEqual(titels(Object.assign(act(), { caps: [] })), []); assert.deepEqual(titels(zaak('museum', { caps: ['tickets'] })), []);
});
test('een huurauto: vrij in al uw dagen, vanaf de landing, en voor uw leeftijd', () => {
  const auto = (m, z) => zaak('verhuur', Object.assign({ autos: [Object.assign({ id: 'a', name: 'Auto', dagprijs: 50.25 }, m)] }, z)), met = b => ({ transactiesLid: { boekingenVanZaak: () => [Object.assign({ kind: 'huur', autoId: 'a', van: dag(5), tot: dag(7), status: 'bevestigd' }, b)] } }), vrij = b => titels(auto(), {}, met(b)).length;
  assert.deepEqual(rijen(auto()), [{ soort: 'auto', code: 'VERHUUR', zaak: 'Zaak verhuur', bron: 'aanbod:VERHUUR', id: 'a', titel: 'Auto', datum: dag(5), tot: dag(7), tijden: [], prijs: 10050, regel: 'open', link: '/apps/mall.html' }]);
  assert.deepEqual([{}, { van: dag(3), tot: dag(5) }, { van: dag(3), tot: dag(6) }, { van: dag(7), tot: dag(9) }, { van: dag(6), tot: dag(9) }, { autoId: 'b' }, { kind: 'proefrit' }, { status: 'geannuleerd' }, { status: 'geweigerd' }, { status: 'afgerond' }, { status: 'aangevraagd' }].map(vrij), [0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0]);
  assert.deepEqual([[30, 30], [31, 30], [undefined, null], [21, null]].map(([minLeeftijd, leeftijd]) => titels(auto({ minLeeftijd }), {}, {}, { key: 'x', leeftijd }).length), [1, 0, 1, 0]); assert.equal(titels(auto({ actief: false })).length, 0); assert.equal(rijen(auto({ dagprijs: undefined }))[0].prijs, null); assert.equal(rijen(auto({ dagprijs: 0 }))[0].prijs, 0);
  assert.deepEqual([dag(5), dag(6), dag(7)].map(d => rijen(auto(), { geland: d + ' 10:00' }).map(x => [x.datum, x.prijs])), [[[dag(5), 10050]], [[dag(6), 5025]], []]); assert.deepEqual(titels(auto(), { tot: dag(5) }), []); assert.equal(titels(auto({}, { type: 'tweewielers' })).length, 1); assert.equal(titels(auto({}, { type: 'garage' })).length, 0); assert.equal(titels(auto({}, { autos: undefined })).length, 0);
});
