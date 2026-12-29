/* Het echte aanbod op een bestemming (kern/bestemmingsaanbod.js) en een vervangende
   kamer of tafel (kern/verblijf/vervang.js, kern/ervaring/tafel-vervang.js).
   Draai los: node --test test/bestemmingsaanbod.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { maakBestemmingsaanbod } = require('../server/kern/bestemmingsaanbod');

// 'vandaag' is de dag van het huis, niet die van UTC: na middernacht in Amsterdam is het in UTC nog gisteren
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const dag = (n) => plusDagen(datumIn(), n);
const zaak = (code, type, meer) => Object.assign({ code, name: code, type, city: 'Pôrto' }, meer);
function kernMet(zaken, meer) {
  return Object.assign({ db: { data: { suppliers: zaken }, capsVan: s => s.caps || [] }, transactiesLid: { boekingenVanZaak: () => [{ kind: 'huur', autoId: 'a1', van: dag(5), tot: dag(8), status: 'aangevraagd' }] },
    leeftijdVan: x => x, geborenVan: s => s.leeftijd, salonZichtbaar: s => !s.weg, optieAan: (s, o) => o === 'events' || !!s.vooraf,
    verblijfVrij: (c, id) => id !== 'bezet', ticketsVoorSlot: (c, a, d, t) => (t === '10:00' ? [{ personen: 9 }] : []),
    vakwerk: { slots: (c, id, d) => ({ tijden: d === dag(6) ? ['11:00', '13:00'] : [] }) },
    foodcourt: { isEetgelegenheid: s => s.type === 'restaurant', tijden: (c, d) => ({ slots: [{ tijd: '20:00', vol: d === dag(5) }] }) } }, meer);
}
const VOL = () => [
  zaak('HOTEL', 'hotel', { rooms: [{ id: 'k', name: 'Kamer', price: 100, available: true }, { id: 'bezet', name: 'Vol', price: 1, available: true }, { id: 'd', name: 'Dicht', price: 1, available: false }] }),
  zaak('SPA', 'zorg', { rooms: [{ id: 'c', name: 'Cabine', price: 0, available: true }] }),
  zaak('ETEN', 'restaurant', { tables: [{ seats: 4 }] }),
  zaak('CLUB', 'club', { events: [{ id: 'e', name: 'Nacht', published: true, date: dag(6), time: '23:00', capacity: 10, guests: [] }, { id: 'v', name: 'Voorbeeld', published: true, voorbeeld: true, date: dag(6), capacity: 10 },
    { id: 'x', name: 'Vol', published: true, date: dag(6), capacity: 3, guests: [{ key: 'z', qty: 2 }] }, { id: 'c', name: 'Concept', date: dag(6), capacity: 9 }] }),
  zaak('MODE', 'modehuis', { caps: ['retail', 'services'], services: [{ id: 's', name: 'Privé shoppen met stylist', price: 0 }] }),
  zaak('WINKEL', 'retail', { caps: ['retail'] }),
  zaak('KLUS', 'vakwerk', { caps: ['services'], services: [{ id: 's', name: 'Lekkage', price: 9 }] }),
  zaak('MUSEUM', 'museum', { caps: ['tickets'], activiteiten: [{ id: 'm', name: 'Museum', prijs: 12, capaciteit: 10, tijden: ['10:00', '14:00'] }] }),
  zaak('AUTO', 'verhuur', { autos: [{ id: 'a1', name: 'Bezet', dagprijs: 5 }, { id: 'a2', name: 'Vrij', dagprijs: 50 }] })];
const wens = { stad: 'porto', van: dag(5), tot: dag(7), personen: 2 };
const plat = r => Object.fromEntries(r.soorten.map(s => [s.soort, s.items.map(i => i.titel)]));

test('alleen wat echt vrij is komt erin, van slapen tot clubs en vip-shopping', () => {
  const r = maakBestemmingsaanbod({ kern: kernMet(VOL()) }).bestemmingsaanbod({ key: 'x', leeftijd: 30 }, wens);
  assert.deepEqual(plat(r), { verblijf: ['Kamer'], tafel: ['Tafel voor 2'], club: ['Nacht'], shopping: ['Privé shoppen met stylist'], activiteit: ['Museum'], auto: ['Vrij'] });
  const per = Object.fromEntries(r.soorten.map(s => [s.soort, s.items[0]]));
  assert.equal(per.verblijf.prijs, 20000); assert.equal(per.tafel.datum, dag(6), 'de eerste dag met plaats'); assert.deepEqual(per.activiteit.tijden, ['14:00']);
  assert.equal(per.activiteit.regel, 'open', 'waar betaald moet worden, gaat het in de eigen app verder');
  assert.ok(r.soorten.flatMap(s => s.items).every(i => i.bron === 'aanbod:' + i.code), 'elke prijs noemt het eigen aanbod van de zaak waar hij uit komt');
  assert.doesNotMatch(JSON.stringify(r), /"zaak:/, 'de interne zaakvlag gaat niet mee naar het lid');
});
test('geen aanbod is geen regel; onder 18 geen clubs; een verborgen zaak telt niet; een kapotte bron heet zo', () => {
  const doe = (z, s, w, k) => maakBestemmingsaanbod({ kern: kernMet(z, k) }).bestemmingsaanbod(s || { key: 'x', leeftijd: 30 }, w || wens);
  assert.deepEqual(doe([]).soorten, []);
  assert.deepEqual(doe(VOL(), null, Object.assign({}, wens, { stad: 'Rome' })).soorten, []);
  assert.ok(!plat(doe(VOL(), { key: 'x', leeftijd: 17 })).club); assert.ok(!plat(doe(VOL(), { key: 'x', leeftijd: null })).club, 'onbekende leeftijd ook niet');
  assert.deepEqual(doe(VOL().map(s => Object.assign(s, { weg: true }))).soorten, []);
  assert.deepEqual(doe(VOL(), null, null, { foodcourt: null }).stil, ['Uit eten']);
  assert.equal(doe([], null, { stad: 'porto', van: '2020-01-01' }).status, 400); assert.equal(doe([], null, { stad: 'porto', van: '2020-01-01', tot: dag(-1) }).status, 400); assert.equal(doe([], null, Object.assign({}, wens, { personen: 99 })).status, 400);
});
test('na de landing en voor het vertrek: een kamer voor de nacht, en geen tafel op een uur dat u er niet bent', () => {
  const zaken = VOL(), kern = kernMet(zaken, { foodcourt: { isEetgelegenheid: s => s.type === 'restaurant', tijden: () => ({ slots: ['12:00', '13:00', '19:30', '20:30'].map(tijd => ({ tijd, vol: false })) }) } });
  const doe = w => Object.fromEntries(maakBestemmingsaanbod({ kern }).bestemmingsaanbod({ key: 'x', leeftijd: 30 }, Object.assign({ stad: 'porto', personen: 2 }, w)).soorten.map(s => [s.soort, s.items[0]]));
  const avond = doe({ van: dag(5), tot: dag(7), geland: dag(5) + ' 19:30' }); assert.deepEqual([avond.tafel.datum, avond.tafel.tijden], [dag(5), ['20:30']], 'niet twaalf uur, toen vloog u nog, en ook niet in de minuut van de landing');
  assert.deepEqual([doe({ van: dag(5), tot: dag(7), geland: dag(5) + ' 23:00' }).tafel.datum, avond.auto.datum], [dag(6), dag(5)]);
  /* geland om half een 's nachts: de kamer begint een dag eerder, de rest bij de landing */
  const nacht = doe({ van: dag(5), tot: dag(8), geland: dag(6) + ' 00:30' }); assert.deepEqual([nacht.verblijf.datum, nacht.tafel.datum, nacht.auto.datum, nacht.auto.prijs], [dag(5), dag(6), dag(6), 10000], 'de auto pas vanaf de landing, en zonder de nacht ervoor');
  /* een nacht bij de overstap: om negen uur vliegt u alweer verder */
  const door = doe({ van: dag(5), tot: dag(6), geland: dag(6) + ' 00:30', weg: dag(6) + ' 09:00' }); assert.deepEqual([door.verblijf.tot, door.tafel, door.auto, door.club], [dag(6), undefined, undefined, undefined]);
  assert.equal(doe({ van: dag(5), tot: dag(7), geland: dag(6) + ' 23:30' }).club, undefined, 'het feest begon al');
  for (const geland of ['vanavond', [dag(5) + ' 19:30'], '2099-01-01', null]) assert.deepEqual(doe({ van: dag(5), tot: dag(7), geland }).tafel.tijden[0], '12:00', 'geen moment, dan tellen alle tijden');
});
test('wie al op reis is zoekt vanaf vandaag, en op RTG Airport in de stad van de luchthaven', () => {
  const doe = (w, k) => maakBestemmingsaanbod({ kern: kernMet(VOL(), k) }).bestemmingsaanbod({ key: 'x', leeftijd: 30 }, w);
  const r = doe({ stad: 'porto', van: dag(-2), tot: dag(3), personen: 2 }); assert.deepEqual([r.ok, r.tot, r.soorten.find(s => s.soort === 'verblijf').items[0].prijs], [true, dag(3), 30000], 'drie nachten, en niet vijf');
  const stadVan = p => (p === 'RTG Airport' ? 'Pôrto' : p); assert.ok(doe(Object.assign({}, wens, { stad: 'RTG Airport' }), { lucht: { stadVan } }).soorten.length > 3);
});

function hotels() {
  const huis = (code, price, city) => ({ code, name: code, type: 'hotel', city: city || 'Porto', rooms: [{ id: 'r', name: 'Kamer', price, available: true }] });
  const zaken = [huis('A', 100), huis('B', 90), huis('C', 95), huis('D', 300), huis('E', 10, 'Rome'), Object.assign(huis('SPA', 100), { type: 'zorg' })], db = { data: { verblijven: [], suppliers: zaken } }, meldingen = [], stil = () => {};
  const v = require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: (x, n) => String(x || '').slice(0, n), findSupplier: c => zaken.find(s => s.code === c), notify: (k, m) => meldingen.push(m.body), notifySupplier: stil, sseToSupplier: stil, sseToCustomer: stil });
  const S = { key: 'lid', tier: 'rtg' }, oud = v.verblijfBoek(S, 'Zwaluw', { supplierCode: 'A', roomId: 'r', aankomst: dag(5), vertrek: dag(8), notitie: 'allergie' }).verblijf;
  v.verblijfBeslis(zaken[0], oud.id, 'bevestig');
  const beslis = (n, actie) => v.verblijfBeslis(zaken.find(z => z.code === n.supplierCode), n.id, actie);
  const open = () => v.mijnVerblijven('lid').filter(x => x.status === 'aangevraagd')[0];
  return { v, S, oud, zaken, beslis, open, meldingen, status: () => v.mijnVerblijven('lid').find(x => x.id === oud.id).status };
}
const kies = (o, kenmerk) => ({ kenmerk, keuze: o.keuze, van: o.van, tot: o.tot, totaal: o.totaal });

test('een andere kamer: eerst dezelfde, en de oude vervalt pas bij het ja', () => {
  const w = hotels(), o = w.v.verblijfHerstel.opties('lid', w.oud.id, dag(6), dag(9));
  assert.deepEqual(o.map(x => x.keuze), ['A:r', 'C:r', 'B:r', 'D:r'], 'zelfde kamer eerst, dan de prijs die het dichtst bij ligt; Rome nooit');
  assert.deepEqual(w.v.verblijfHerstel.opties('ander', w.oud.id, dag(6), dag(9)), []);
  for (const [a, b] of [[dag(-1), dag(2)], [dag(6), dag(6)], [dag(9), dag(6)], ['', dag(9)], ['2099-1-1', 'x']]) assert.deepEqual(w.v.verblijfHerstel.opties('lid', w.oud.id, a, b), [], a + ' tot ' + b + ' is geen verblijf');
  const vraag = kies(o[0], w.oud.id);
  assert.equal(w.v.verblijfHerstel.vraag({ key: 'ander' }, vraag).status, 404);
  assert.equal(w.v.verblijfHerstel.vraag(w.S, Object.assign({}, vraag, { totaal: 1 })).status, 409);
  assert.equal(w.v.verblijfHerstel.vraag(w.S, vraag).ok, true); assert.equal(w.v.verblijfHerstel.vraag(w.S, vraag).herhaald, true);
  assert.equal(w.status(), 'bevestigd'); assert.deepEqual([w.v.verblijfHerstel.vervangen(w.oud.id), w.v.verblijfHerstel.vervangen(w.open().id)], [true, false], 'de oude wijkt voor de aanvraag, en niet andersom');
  assert.equal(w.beslis(w.open(), 'bevestig').ok, true, 'de eigen oude boeking zit niet in de weg'); assert.equal(w.status(), 'geannuleerd');
  assert.equal(w.v.verblijfHerstel.vervangen(w.oud.id), false, 'na het ja verbergt niets de nieuwe kamer');
});
test('langer blijven: de prijs per nacht telt, en het akkoord is de grens', () => {
  const w = hotels(), o = w.v.verblijfHerstel.opties('lid', w.oud.id, dag(5), dag(10)); assert.deepEqual(o.map(x => [x.keuze, x.totaal, x.was]), [['A:r', 50000, 30000], ['B:r', 45000, 30000], ['C:r', 47500, 30000], ['D:r', 150000, 30000]]);
  w.v.verblijfHerstel.vraag(w.S, kies(o[0], w.oud.id)); w.beslis(w.open(), 'weiger'); const n = w.open(); assert.deepEqual([n.supplierCode, n.aankomst, n.vertrek, n.totaal], ['B', dag(5), dag(10), 450], 'na een nee dezelfde dagen, het dichtst bij wat hij betaalde');
});
test('nee, nee, nee: RTG zoekt door, nooit duurder dan het akkoord, en de oude blijft staan', () => {
  const w = hotels(), o = w.v.verblijfHerstel.opties('lid', w.oud.id, dag(6), dag(9))[0];
  w.v.verblijfHerstel.vraag(w.S, kies(o, w.oud.id));
  const gevraagd = [];
  for (let n = w.open(); n; n = w.open()) { gevraagd.push(n.supplierCode); if (n.supplierCode !== 'A') assert.equal(n.notitie, '', 'een ander huis krijgt de notitie niet'); w.beslis(n, 'weiger'); }
  assert.deepEqual(gevraagd, ['A', 'C', 'B'], 'D is duurder en wordt nooit gevraagd');
  assert.equal(w.status(), 'bevestigd'); assert.match(w.meldingen.at(-1), /staat er nog/);
});

test('een andere tafel: hetzelfde adres eerst, na een nee het volgende, en waar geld aan hangt nooit vanzelf', () => {
  const T = (code, meer) => Object.assign({ code, name: code, type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }] }, meer);
  const zaken = [T('A'), T('B'), T('C', { settings: { aanbetalingCenten: 500 } })], db = { data: { suppliers: zaken, reserveringen: [] } }, meldingen = [];
  let teller = 0;
  const maak = (key, code, b) => { const r = Object.assign({ id: 't' + (++teller), customerKey: key, customerCodename: 'Zwaluw', supplierCode: b.supplierCode, supplierName: b.supplierCode, status: 'aangevraagd' }, b); db.data.reserveringen.push(r); return { ok: true, reservering: r }; };
  const { tafelHerstel, naBesluit } = require('../server/kern/ervaring/tafel-vervang')({ db, save() {}, findSupplier: c => zaken.find(s => s.code === c), notify: (k, m) => meldingen.push(m.body), vandaag: () => dag(0) },
    { reserveer: (s, c, b) => maak(s.key, c, b), annuleer: (k, id) => { db.data.reserveringen.find(r => r.id === id).status = 'geannuleerd'; return { ok: true }; } });
  const oud = maak('lid', '', { supplierCode: 'A', datum: dag(5), tijd: '20:00', personen: 2 }).reservering, S = { key: 'lid' };
  const o = tafelHerstel.opties('lid', oud.id, dag(6)); assert.deepEqual(o.map(x => [x.keuze, x.van]), [['A', dag(6)], ['B', dag(6)]]); assert.deepEqual(tafelHerstel.opties('lid', oud.id, dag(-1)), []);
  assert.equal(tafelHerstel.vraag(S, { kenmerk: oud.id, keuze: 'A', van: dag(6) }).ok, true); assert.equal(tafelHerstel.vraag(S, { kenmerk: oud.id, keuze: 'A', van: dag(6) }).herhaald, true);
  const besluit = (code, status) => { const r = db.data.reserveringen.find(x => x.supplierCode === code && x.vervangt === oud.id && x.status === 'aangevraagd'); r.status = status; naBesluit(r); };
  besluit('A', 'geweigerd'); assert.equal(oud.status, 'aangevraagd'); besluit('B', 'bevestigd'); assert.equal(oud.status, 'geannuleerd');
  const straf = maak('lid', '', { supplierCode: 'A', datum: dag(9), tijd: '20:00', personen: 2, perDirect: true }).reservering;
  assert.deepEqual(tafelHerstel.opties('lid', straf.id, dag(10)), []);
});

test('een modehuis verkoopt tijdvakken: vip-shopping leunt op de echte agenda van de winkel', () => {
  const s = zaak('MODE', 'modehuis', { services: [{ id: 's', name: 'Privé', price: 50, duurMin: 60 }], vakUren: { dagen: Array(7).fill(true), van: '10:00', tot: '12:00' } });
  const maak = type => require('../server/kern/vakwerk').maakVakwerk({ db: { data: {} }, save() {}, findSupplier: () => Object.assign(s, { type }), boekingenVanZaak: () => [], ordersVanZaak: () => [] }).vakwerk;
  assert.deepEqual(maak('modehuis').slots('MODE', 's', dag(6)).tijden, ['10:00', '11:00']);
  assert.equal(maak('restaurant').slots('MODE', 's', dag(6)).status, 403);
});
