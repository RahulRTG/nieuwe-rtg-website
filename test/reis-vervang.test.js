/* EEN ANDERE KAMER OF TAFEL ALS DE REIS VERSCHUIFT (kern/verblijf/vervang.js en
   kern/ervaring/tafel-vervang.js). test/reis-gevolgen.test.js loopt de hele weg
   van vlucht tot aanvraag; hier staan de regels zelf, een voor een:
   - wie RTG mag vragen: hetzelfde huis eerst, dan een huis van dezelfde soort in
     dezelfde plaats dat open is, te zien is en plaats heeft;
   - tot welke prijs, en wat er nooit vanzelf gaat (geld, een verlopen dag);
   - wat er staat na een ja, na een nee, na een dubbele tik en na "terug";
   - dat twee gelijke vragen op hetzelfde moment niet samen in de opslag komen;
   - wat een ander huis over het lid te weten krijgt: de notitie niet.
   Draai los: node --test test/reis-vervang.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const tz = require('../server/kern/tijdzone');

const D = n => tz.plusDagen(tz.datumIn(), n), S = { key: 'lid', tier: 'rtg' }, stil = () => {};
const kamers = (...rij) => rij.map(([id, price, available = true]) => ({ id, name: 'Kamer ' + id, price, available }));
function hotels(meer = []) {
  const zaken = [{ code: 'A', type: 'hotel', city: 'Porto', rooms: kamers(['r1', 100], ['r2', 130], ['r3', 90, false]) }, { code: 'B', type: 'apartment', city: ' porto ', rooms: kamers(['b', 70]) }, { code: 'C', type: 'villa', city: 'Porto', rooms: kamers(['c', 110]) },
    { code: 'D', type: 'hotel', city: 'Lyon', rooms: kamers(['d', 100]) }, { code: 'E', type: 'wellness', city: 'Porto', rooms: kamers(['e', 100]) }, { code: 'F', type: 'hotel', rooms: kamers(['f', 100]) },
    { code: 'G', type: 'hotel', city: 'Porto', rooms: kamers(['g', 100]), settings: { ordersOpen: false } }, { code: 'H', type: 'hotel', city: 'Porto', rooms: kamers(['h', 100]), mall: { verborgen: true } }, { code: 'I', type: 'hotel', city: 'Porto' }].concat(meer);
  for (const z of zaken) z.name = 'Huis ' + z.code;
  const db = { data: { suppliers: zaken, verblijven: [], posSales: {} } }, berichten = [], vind = c => zaken.find(z => z.code === c);
  const k = require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: (x, n) => String(x || '').slice(0, n), findSupplier: vind, notify: (key, m) => berichten.push([key, m.body]), notifySupplier: stil, sseToSupplier: stil, sseToCustomer: stil });
  const h = k.verblijfHerstel, rij = () => db.data.verblijven, op = id => rij().find(v => v.id === id);
  const slaap = (code, roomId, a, b, m = {}, wie = S) => { const r = k.verblijfBoek(wie, 'Zwaluw', Object.assign({ supplierCode: code, roomId, aankomst: D(a), vertrek: D(b) }, m)); assert.ok(r.ok, r.error); if (m.wacht !== true) k.verblijfBeslis(vind(code), r.verblijf.id, 'bevestig'); return r.verblijf.id; };
  const besluit = (id, actie) => { const r = k.verblijfBeslis(vind(op(id).supplierCode), id, actie); assert.ok(r.ok, r.error); };
  const keuzes = (id, a, b) => h.opties('lid', id, D(a), D(b)).map(o => o.keuze + ' ' + o.totaal);
  const vraag = (id, keuze, a, b, meer) => { const o = h.opties('lid', id, D(a), D(b)).find(x => x.keuze === keuze) || {}; return h.vraag(S, Object.assign({ kenmerk: id, keuze, van: D(a), tot: D(b), totaal: o.totaal }, meer)); };
  const staat = () => rij().filter(v => ['aangevraagd', 'bevestigd'].includes(v.status)).map(v => v.supplierCode + ':' + v.roomId + ' ' + v.status).sort();
  return { k, h, db, vind, op, slaap, besluit, keuzes, vraag, staat, berichten };
}

test('een voorstel van de zaak dat verliep staat niet meer in de reisagenda; wat nog loopt wel', () => {
  const uur = n => ({ geldigTot: new Date(Date.now() + n * 3600000).toISOString() }), rij = (id, status, tegenvoorstel) => ({ id, customerKey: 'lid', status, datum: D(3), tijd: '19:00', personen: 2, supplierCode: 'T', supplierName: 'Tafel', tegenvoorstel });
  const db = { data: { reserveringen: [rij('loopt', 'tegenvoorstel', uur(1)), rij('verlopen', 'tegenvoorstel', uur(-1)), rij('zonder', 'tegenvoorstel'), rij('vast', 'bevestigd', uur(-1))] } };
  const agenda = require('../server/kern/ervaring/leden/spaarpot')({ db, boekingenVanKlant: () => [], vandaag: () => D(0) }).agendaVoor('lid');
  assert.deepEqual(agenda.dagen.flatMap(d => d.items.map(i => i.ref)), ['loopt', 'vast']);
});

test('in de reisagenda staan alleen eigen tafels, van vandaag af, en niets dat is afgezegd of geweigerd', () => {
  const rij = (id, d, status = 'bevestigd', customerKey = 'lid') => ({ id, customerKey, status, datum: D(d), tijd: '19:00', personen: 2, supplierCode: 'T', supplierName: 'Tafel' });
  const db = { data: { reserveringen: [rij('mijn', 3), rij('andermans', 3, 'bevestigd', 'ander'), rij('open', 3, 'aangevraagd'), rij('af', 3, 'geannuleerd'), rij('nee', 3, 'geweigerd'), rij('gisteren', -1), rij('vandaag', 0)] } };
  assert.deepEqual(require('../server/kern/ervaring/leden/spaarpot')({ db, boekingenVanKlant: () => [], vandaag: () => D(0) }).agendaVoor('lid').dagen.flatMap(d => d.items.map(i => i.ref)), ['vandaag', 'mijn', 'open']);
});

test('een kamer: wie RTG mag vragen, en in welke volgorde', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12);
  assert.deepEqual(w.keuzes(id, 11, 13), ['A:r1 20000', 'A:r2 26000', 'C:c 22000', 'B:b 14000'], 'dezelfde kamer, hetzelfde huis, en dan wat het dichtst bij uw prijs ligt; geen andere stad, geen spa, niets dat dicht of verborgen is');
  const o = w.h.opties('lid', id, D(11), D(13))[0]; assert.deepEqual([o.titel, o.van, o.tot, o.was], ['Huis A, Kamer r1', D(11), D(13), 20000]);
  /* bezet door een ander telt, uw eigen oude kamer niet, en een vrije nacht ernaast ook niet */
  w.slaap('B', 'b', 12, 13, {}, { key: 'ander', tier: 'rtg' }); assert.deepEqual(w.keuzes(id, 11, 13), ['A:r1 20000', 'A:r2 26000', 'C:c 22000']); assert.ok(w.keuzes(id, 10, 12).includes('B:b 14000'));
  /* hooguit vier, en zonder huis, zonder nacht of voor vandaag niets */
  const veel = hotels(['K', 'L'].map(code => ({ code, type: 'hotel', city: 'PORTO', rooms: kamers(['x', 100]) }))), v = veel.slaap('A', 'r1', 10, 12); assert.deepEqual(veel.keuzes(v, 11, 13), ['A:r1 20000', 'A:r2 26000', 'K:x 20000', 'L:x 20000']); assert.deepEqual(veel.keuzes(v, 11, 12)[0], 'A:r1 10000', 'een nacht kan ook');
  for (const [a, b] of [[11, 11], [12, 11], [-1, 2]]) assert.deepEqual(w.keuzes(id, a, b), [], a + '-' + b); assert.deepEqual(w.h.opties('lid', id, 'morgen', D(13)), []); assert.deepEqual(w.h.opties('lid', id, D(11), null), []);
  assert.equal(w.keuzes(id, 0, 2).length, 4, 'vandaag kan nog'); assert.deepEqual(w.h.opties('ander', id, D(11), D(13)), [], 'andermans verblijf');
  w.db.data.suppliers.shift(); assert.deepEqual(w.keuzes(id, 11, 13), [], 'het huis is weg');
});
test('een kamer die al begonnen is laat RTG staan; een aanvraag voor vandaag nog niet', () => {
  const w = hotels(), vast = w.slaap('A', 'r1', 0, 3), open = w.slaap('C', 'c', 0, 3, { wacht: true }), morgen = w.slaap('B', 'b', 1, 3);
  assert.deepEqual(w.keuzes(vast, 1, 4), []); assert.ok(w.keuzes(open, 1, 4).length); assert.ok(w.keuzes(morgen, 2, 4).length);
  w.op(vast).status = 'ingecheckt'; assert.deepEqual(w.keuzes(vast, 1, 4), []);
});
test('een andere kamer vragen: een aanvraag tegelijk, de oude blijft tot het ja, en een dubbele tik doet niets', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12, { notitie: 'pinda-allergie', personen: 3 });
  assert.equal(w.h.vervangen(id), false); assert.equal(w.h.eerder('lid', id), null, 'een gewone kamer komt nergens voor in de plaats');
  const een = w.vraag(id, 'A:r1', 11, 13); assert.deepEqual([een.ok, een.titel], [true, 'Huis A, Kamer r1']); assert.deepEqual([w.op(een.id).notitie, w.op(een.id).personen, w.op(een.id).vervangt, w.op(een.id).vervangMax], ['pinda-allergie', 3, id, 20000]);
  assert.equal(w.h.vervangen(id), true); assert.deepEqual(w.h.eerder('lid', een.id), { keuze: 'terug', titel: 'Huis A, Kamer r1', van: D(10), tot: D(12), totaal: 20000, was: 20000 });
  assert.deepEqual(w.vraag(id, 'A:r1', 11, 13), { ok: true, herhaald: true, titel: 'Huis A, Kamer r1', id: een.id }); assert.deepEqual(w.vraag(een.id, 'A:r1', 11, 13).herhaald, undefined, 'vanaf de aanvraag zelf is het een nieuwe vraag');
  /* andere dagen is een andere vraag, ook als er maar een kant verschuift */
  const w2 = hotels(), k = w2.slaap('A', 'r1', 10, 12), a = w2.vraag(k, 'A:r1', 11, 13), b = w2.vraag(k, 'A:r1', 11, 14), c = w2.vraag(k, 'B:b', 12, 14);
  assert.deepEqual([a, b, c].map(x => [x.ok, x.herhaald, w2.op(x.id).status]), [[true, undefined, 'geannuleerd'], [true, undefined, 'geannuleerd'], [true, undefined, 'aangevraagd']]); assert.equal(w2.op(c.id).notitie, ''); assert.equal(w2.op(b.id).vervangMax, 30000, 'drie nachten voor uw oude prijs per nacht'); assert.equal(w2.op(c.id).vervangMax, 20000);
  const terug = w2.vraag(k, 'A:r1', 11, 13); assert.deepEqual([terug.ok, terug.herhaald], [true, undefined], 'een ingetrokken aanvraag loopt niet meer');
  /* een andere kamer van hetzelfde lid op dezelfde dagen is niet deze */
  const los = hotels(), x = los.slaap('A', 'r1', 10, 12), y = los.slaap('A', 'r2', 10, 12); los.vraag(x, 'C:c', 11, 13); assert.equal(los.vraag(y, 'B:b', 11, 13).herhaald, undefined); assert.equal(los.staat().length, 4);
});
test('een kamer: wat er niet kan staat er eerlijk bij', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12, { notitie: 'pinda-allergie' });
  assert.deepEqual(w.h.vraag(S, { kenmerk: 'weg', keuze: 'A:r1' }), { status: 404, error: 'Verblijf niet gevonden.' }); assert.equal(w.h.vraag({ key: 'ander' }, { kenmerk: id, keuze: 'terug' }).status, 404);
  assert.deepEqual(w.vraag(id, 'A:r1', 11, 13, { totaal: 19999 }), { status: 409, error: 'De kamer of de prijs is intussen veranderd.', staat: true }); assert.equal(w.vraag(id, 'D:d', 11, 13).status, 409, 'een huis dat niet in de lijst stond');
  /* het huis gaat dicht terwijl het lid kijkt: de lijst is dan ook anders */
  w.vind('A').settings = { ordersOpen: false }; assert.equal(w.vraag(id, 'A:r1', 11, 13, { totaal: 20000 }).staat, true); delete w.vind('A').settings;
  const c = w.vraag(id, 'C:c', 11, 13); assert.equal(w.op(c.id).notitie, '', 'een ander huis kreeg de notitie nooit'); assert.equal(w.op(c.id).vervangMax, 22000, 'dit akkoord was hoger dan de oude prijs');
  assert.deepEqual(w.h.vraag(S, { kenmerk: c.id, keuze: 'terug' }), { ok: true, terug: true, titel: 'Huis A, Kamer r1' }); assert.deepEqual(w.staat(), ['A:r1 bevestigd']);
  w.op(id).status = 'geannuleerd'; assert.deepEqual(w.vraag(id, 'A:r1', 11, 13), { status: 409, error: 'Dit verblijf is al geannuleerd.' });
  /* een kamer kan niet langer dan zestig nachten; dan blijft de oude staan */
  const lang = hotels(), l = lang.slaap('A', 'r1', 10, 12), uit = lang.vraag(l, 'A:r1', 11, 80); assert.deepEqual([uit.status, uit.staat, lang.staat()], [400, true, ['A:r1 bevestigd']]);
});
test('na het ja van het huis vervalt de oude kamer, en lukt dat niet dan hoort het lid dat', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12), n = w.vraag(id, 'C:c', 11, 13); w.besluit(n.id, 'bevestig');
  assert.deepEqual(w.staat(), ['C:c bevestigd']); assert.equal(w.h.eerder('lid', n.id), null, 'bevestigd: er is geen eerdere meer'); assert.match(w.h.vraag(S, { kenmerk: n.id, keuze: 'terug' }).error, /intussen bevestigd en uw eerdere kamer is vervallen/);
  /* op de aankomstdag kan het lid zelf niet annuleren: hetzelfde huis stemde al in, een ander huis moet hij bellen */
  for (const [keuze, over] of [['A:r2', []], ['C:c', ['A:r1 bevestigd']]]) {
    const v = hotels(), oud = v.slaap('A', 'r1', 1, 4), nieuw = v.vraag(oud, keuze, 2, 5); v.op(oud).aankomst = D(0); v.besluit(nieuw.id, 'bevestig');
    assert.deepEqual(v.staat(), over.concat(keuze + ' bevestigd').sort(), keuze); assert.equal(v.berichten.some(b => /^Uw nieuwe kamer is bevestigd, maar Huis A staat ook nog\. Bel dat huis/.test(b[1])), over.length > 0, keuze);
  }
});
test('na een nee vraagt RTG het volgende huis, nooit duurder dan goedgekeurd, en anders staat de oude er nog', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12), een = w.vraag(id, 'A:r1', 11, 13); assert.equal(w.op(een.id).vervangMax, 20000); w.vind('C').rooms[0].price = 100;
  w.besluit(een.id, 'weiger'); assert.deepEqual(w.staat(), ['A:r1 bevestigd', 'C:c aangevraagd'], 'precies de goedgekeurde prijs mag, de duurdere kamer in hetzelfde huis niet'); assert.match(w.berichten.at(-1)[1], /^Huis A kon niet\. RTG heeft Huis C, Kamer c voor u aangevraagd\.$/);
  assert.equal(w.h.eerder('lid', een.id), null, 'een geweigerde aanvraag loopt niet meer');
  const twee = w.db.data.verblijven.find(v => v.status === 'aangevraagd'); assert.deepEqual([twee.vervangt, twee.vervangMax, twee.vervangGeweigerd], [id, 20000, ['A:r1']]);
  w.besluit(twee.id, 'weiger'); const drie = w.db.data.verblijven.find(v => v.status === 'aangevraagd'); assert.deepEqual([drie.supplierCode, drie.vervangGeweigerd], ['B', ['A:r1', 'C:c']]);
  w.besluit(drie.id, 'weiger'); assert.deepEqual(w.staat(), ['A:r1 bevestigd']); assert.equal(w.berichten.at(-1)[1], 'We vonden geen andere kamer binnen uw prijs. Uw oude boeking bij Huis A staat er nog; pas die zelf aan.');
  /* zei het huis eerst nee tegen de oude aanvraag, dan heeft het lid niets: "terug" zegt dat eerlijk, en RTG zoekt door */
  const u = hotels(), eerst = u.slaap('A', 'r1', 10, 12, { wacht: true }), erna = u.vraag(eerst, 'A:r1', 11, 13); u.vind('C').rooms[0].price = 100; u.besluit(eerst, 'weiger');
  assert.equal(u.h.vraag(S, { kenmerk: erna.id, keuze: 'terug' }).error, 'Uw eerdere kamer kan niet meer. Uw aanvraag voor ' + D(11) + ' loopt nog. Kijk bij uw verblijven.'); assert.deepEqual(u.staat(), ['A:r1 aangevraagd']);
  u.besluit(erna.id, 'weiger'); assert.deepEqual(u.staat(), ['C:c aangevraagd']); assert.match(u.berichten.at(-1)[1], /^Huis A kon niet\. RTG heeft Huis C, Kamer c voor u aangevraagd\.$/);
  for (let i = 0; i < 2; i++) u.besluit(u.db.data.verblijven.find(x => x.status === 'aangevraagd').id, 'weiger'); assert.deepEqual([u.staat(), u.berichten.at(-1)[1]], [[], 'We vonden geen andere kamer binnen uw prijs. Uw oude boeking bij Huis A ging ook niet door.']);
  const ja = hotels(), een1 = ja.slaap('A', 'r1', 10, 12, { wacht: true }), twee1 = ja.vraag(een1, 'A:r1', 11, 13); ja.besluit(een1, 'weiger'); ja.besluit(twee1.id, 'bevestig'); assert.deepEqual([ja.staat(), ja.op(een1).status, ja.berichten.some(b => /staat ook nog/.test(b[1]))], [['A:r1 bevestigd'], 'geweigerd', false]);
  /* zei het lid intussen zelf af, dan zoekt RTG niet door */
  const v = hotels(), oud = v.slaap('A', 'r1', 10, 12), n = v.vraag(oud, 'A:r1', 11, 13); v.k.verblijfAnnuleer('lid', oud); const voor = v.berichten.length; v.besluit(n.id, 'weiger'); assert.deepEqual(v.staat(), []); assert.equal(v.berichten.length, voor + 1, 'alleen het bericht van het huis zelf');
});
test('gaf de zaak wat u eerst had toch niet, dan zegt RTG niet dat de nieuwe aanvraag bevestigd is', () => {
  const zegt = (w, id) => w.h.vraag(S, { kenmerk: id, keuze: 'terug' }), nee = error => ({ status: 409, error });
  /* het huis weigert de eerste kamer, terwijl RTG al andere nachten vroeg */
  const w = hotels(), kamer = w.slaap('A', 'r1', 10, 12, { wacht: true }), een = w.vraag(kamer, 'A:r1', 11, 13).id; w.besluit(kamer, 'weiger');
  assert.deepEqual(zegt(w, een), nee('Uw eerdere kamer kan niet meer. Uw aanvraag voor ' + D(11) + ' loopt nog. Kijk bij uw verblijven.')); assert.deepEqual(w.staat(), ['A:r1 aangevraagd']);
  for (const x of w.db.data.verblijven.filter(x => x.status === 'aangevraagd')) w.besluit(x.id, 'weiger');
  /* zei het huis nee en het volgende ja, dan is er wel iets bevestigd */
  const v = hotels(), k = v.slaap('A', 'r1', 10, 12), eerst = v.vraag(k, 'A:r1', 11, 13).id; v.vind('C').rooms[0].price = 100; v.besluit(eerst, 'weiger'); v.besluit(v.db.data.verblijven.find(x => x.status === 'aangevraagd').id, 'bevestig');
  assert.deepEqual([v.staat(), zegt(v, eerst)], [['C:c bevestigd'], nee('De aanvraag is intussen bevestigd en uw eerdere kamer is vervallen. Kijk bij uw verblijven.')]);
  /* en bij een tafel: de zaak zegt nee, of haar voorstel verloopt */
  for (const weg of [{ status: 'geweigerd' }, { status: 'tegenvoorstel', tegenvoorstel: { geldigTot: new Date(Date.now() - 60000).toISOString() } }]) {
    const t = tafels(), tafel = t.eet('T1', 10, { wacht: true }), vraag = t.vraag(tafel, 'T1', 11).id; Object.assign(t.op(tafel), weg);
    assert.deepEqual(zegt(t, vraag), nee('Uw eerdere tafel kan niet meer. Uw aanvraag voor ' + D(11) + ' loopt nog. Kijk bij uw reserveringen.'), weg.status); assert.equal(t.op(vraag).status, 'aangevraagd');
    t.besluit(vraag, 'bevestigd'); assert.deepEqual(zegt(t, vraag), nee('De aanvraag is intussen bevestigd en uw eerdere tafel is vervallen. Kijk bij uw reserveringen.'));
  }
});
test('een geweigerde kamer die nergens voor in de plaats kwam: wat er op die dagen wel kan', () => {
  const w = hotels([{ code: 'K', type: 'hotel', city: 'Porto', rooms: kamers(['k', 100]) }]), id = w.slaap('A', 'r1', 10, 12, { wacht: true }); assert.deepEqual(w.h.anders('lid', id), []);
  w.besluit(id, 'weiger'); assert.deepEqual(w.h.anders('lid', id).map(o => o.keuze), ['A:r2', 'K:k', 'C:c'], 'drie, en niet weer de geweigerde kamer'); assert.deepEqual(w.h.opties('lid', id, D(11), D(13)), [], 'verschuiven kan niet meer'); assert.deepEqual(w.h.anders('lid', 'weg'), []);
});
test('wist het lid zijn account, dan trekt RTG in wat het voor hem vroeg; de rest is niet van RTG', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12), een = w.vraag(id, 'C:c', 11, 13), zelf = w.slaap('B', 'b', 20, 22, { wacht: true }), zij = { key: 'zij', tier: 'rtg' }, hun = w.slaap('A', 'r2', 10, 12, {}, zij), haar = w.h.vraag(zij, { kenmerk: hun, keuze: 'A:r2', van: D(11), tot: D(13), totaal: 26000 });
  assert.ok(een.ok && haar.ok); assert.equal(w.h.stop('lid'), 1); assert.equal(w.h.stop('lid'), 0, 'een tweede keer valt er niets meer in te trekken'); assert.equal(w.h.stop(undefined), 0);
  assert.deepEqual([een.id, id, zelf, haar.id].map(x => w.op(x).status), ['geannuleerd', 'bevestigd', 'aangevraagd', 'aangevraagd'], 'wat het lid zelf boekte en wat een ander vroeg blijft staan');
  assert.match(w.k.verblijfBeslis(w.vind('C'), een.id, 'weiger').error, /is al geannuleerd/); assert.equal(w.db.data.verblijven.length, 5, 'en er komt geen nieuwe aanvraag bij');
  const t = tafels(), eerst = t.eet('T1', 10), vraag = t.vraag(eerst, 'T1', 11).id, los = t.eet('T2', 12, { wacht: true }), tweede = t.eet('T2', 13), voorstel = t.vraag(tweede, 'T2', 14).id;
  Object.assign(t.op(voorstel), { status: 'tegenvoorstel', gevraagdeTijd: '20:00', tijd: '21:30', tegenvoorstel: { geldigTot: new Date(Date.now() + 300000).toISOString() } });
  assert.equal(t.h.stop('ander'), 0); assert.equal(t.h.stop(undefined), 0); assert.equal(t.h.stop('lid'), 2);
  assert.deepEqual([vraag, voorstel, eerst, los].map(x => t.op(x).status), ['geannuleerd', 'geannuleerd', 'bevestigd', 'aangevraagd']);
  const vast = tafels(), ja = vast.vraag(vast.eet('T1', 10), 'T1', 11).id; vast.besluit(ja, 'bevestigd'); assert.deepEqual([vast.h.stop('lid'), vast.op(ja).status], [0, 'bevestigd'], 'zei de zaak al ja, dan vraagt RTG niets meer');
});

function tafels(meer = []) {
  const zaken = [{ code: 'T1', type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }] }, { code: 'T2', type: 'restaurant', city: 'PORTO ', tables: [{ seats: 4 }], settings: { aanbetalingCenten: 0 } }, { code: 'T3', type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }], settings: { aanbetalingCenten: 1 } },
    { code: 'T4', type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }], settings: { reservationsOpen: false } }, { code: 'T5', type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }], mall: { verborgen: true } }, { code: 'T6', type: 'club', city: 'Porto', tables: [{ seats: 4 }] },
    { code: 'T7', type: 'restaurant', city: 'Lyon', tables: [{ seats: 4 }] }, { code: 'T8', type: 'restaurant', tables: [{ seats: 4 }] }, { code: 'T9', type: 'restaurant', city: 'Porto', tables: [{ seats: 1 }] }, { code: 'T0', type: 'restaurant', city: 'Porto' }].concat(meer);
  for (const z of zaken) z.name = 'Eten ' + z.code;
  const db = { data: { suppliers: zaken, reserveringen: [] } }, berichten = [], vind = c => zaken.find(z => z.code === c), rij = () => db.data.reserveringen, op = id => rij().find(r => r.id === id); let n = 0, vol = false;
  const reserveer = (s, codenaam, b) => { if (vol) return { status: 409, error: 'Vol.' }; const r = Object.assign({ id: 'r' + (++n), customerKey: s.key, tier: s.tier, customerCodename: codenaam, supplierName: vind(b.supplierCode).name, status: 'aangevraagd' }, b); rij().push(r); return { ok: true, reservering: r }; };
  const annuleer = (key, id) => { op(id).status = 'geannuleerd'; return { ok: true }; };
  const t = require('../server/kern/ervaring/tafel-vervang')({ db, save: stil, findSupplier: vind, notify: (key, m) => berichten.push(m.body), vandaag: () => D(0) }, { reserveer, annuleer });
  const eet = (code, d, m = {}) => { const id = reserveer(S, 'Zwaluw', Object.assign({ supplierCode: code, datum: D(d), tijd: '20:00', personen: 2 }, m)).reservering.id; if (!m.wacht) op(id).status = 'bevestigd'; return id; };
  const besluit = (id, status) => { op(id).status = status; t.naBesluit(op(id)); }, keuzes = (id, d) => t.tafelHerstel.opties('lid', id, D(d)).map(o => o.keuze), vraag = (id, keuze, d) => t.tafelHerstel.vraag(S, { kenmerk: id, keuze, van: D(d) });
  const staat = () => rij().filter(r => ['aangevraagd', 'bevestigd'].includes(r.status)).map(r => r.supplierCode + ' ' + r.status).sort();
  return { db, h: t.tafelHerstel, naBesluit: t.naBesluit, vind, op, eet, besluit, keuzes, vraag, staat, berichten, zetVol: v => { vol = v; } };
}
test('een tafel: wie RTG mag vragen; waar geld aan hangt blijft aan het lid', () => {
  const w = tafels(), id = w.eet('T1', 10); assert.deepEqual(w.keuzes(id, 11), ['T1', 'T2'], 'geen aanbetaling, niet dicht of verborgen, zelfde soort en plaats, en plek genoeg');
  assert.deepEqual(w.h.opties('lid', id, D(11))[0], { keuze: 'T1', titel: 'Eten T1, tafel voor 2', van: D(11), tijd: '20:00', totaal: 0, was: 0, rang: 0 }); assert.deepEqual(w.keuzes(w.eet('T2', 10), 11), ['T2', 'T1'], 'het eigen adres eerst');
  assert.equal(w.keuzes(id, 0).length, 2, 'vandaag kan nog'); assert.deepEqual(w.keuzes(id, -1), []); for (const d of ['morgen', undefined, '2099-1-1']) assert.deepEqual(w.h.opties('lid', id, d), [], String(d)); assert.deepEqual(w.h.opties('ander', id, D(11)), []);
  w.eet('T2', 11, { personen: 3, customerKey: 'ander' }); assert.deepEqual(w.keuzes(id, 11), ['T1'], 'T2 zit vol');
  for (const m of [{ aanbetalingCenten: 500 }, { perDirect: true, lastMinute: false }]) assert.deepEqual(w.keuzes(w.eet('T1', 10, m), 11), [], JSON.stringify(m)); assert.deepEqual(w.keuzes(w.eet('T1', 10, { aanbetalingCenten: 0 }), 11), ['T1']);
  assert.equal(tafels(['Ta', 'Tb', 'Tc'].map(code => ({ code, type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }] }))).keuzes('r1', 11).length, 0, 'een onbekende reservering'); const veel = tafels(['Ta', 'Tb', 'Tc'].map(code => ({ code, type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }] }))); assert.equal(veel.keuzes(veel.eet('T1', 10), 11).length, 4);
  w.db.data.suppliers.shift(); assert.deepEqual(w.keuzes(id, 11), []);
});
test('een andere tafel vragen: een aanvraag tegelijk, en een dubbele tik doet niets', () => {
  const w = tafels(), id = w.eet('T1', 10, { notitie: 'bij het raam' }), een = w.vraag(id, 'T1', 11); assert.equal(w.h.eerder('lid', id), null);
  assert.deepEqual([een.ok, een.titel, w.op(een.id).notitie, w.op(een.id).vervangt], [true, 'Eten T1, tafel voor 2', 'bij het raam', id]); assert.equal(w.h.vervangen(id), true);
  assert.deepEqual(w.h.eerder('lid', een.id), { keuze: 'terug', titel: 'Eten T1, tafel voor 2', van: D(10), tijd: '20:00', totaal: 0, was: 0 }); assert.deepEqual(w.vraag(id, 'T1', 11), { ok: true, herhaald: true, titel: 'Eten T1, tafel voor 2', id: een.id });
  const twee = w.vraag(id, 'T2', 12); assert.deepEqual([twee.herhaald, w.op(een.id).status, w.op(twee.id).notitie], [undefined, 'geannuleerd', ''], 'een andere dag vervangt de lopende aanvraag, en een ander adres krijgt de notitie niet'); assert.equal(w.vraag(id, 'T1', 11).herhaald, undefined);
  const ander = w.eet('T2', 10), z = w.vraag(ander, 'T2', 11); assert.equal(z.herhaald, undefined, 'een andere tafel op dezelfde dag is niet deze'); assert.equal(w.h.eerder('lid', z.id).titel, 'Eten T2, tafel voor 2', 'en ook niet de eerste tafel in de lijst'); assert.deepEqual(w.h.vraag(S, { kenmerk: z.id, keuze: 'terug' }), { ok: true, terug: true, titel: 'Eten T2, tafel voor 2' }); assert.equal(w.op(z.id).status, 'geannuleerd'); assert.equal(w.op(ander).status, 'bevestigd');
  assert.deepEqual(w.vraag('weg', 'T1', 11), { status: 404, error: 'Reservering niet gevonden.' }); assert.deepEqual(w.vraag(ander, 'T7', 11), { status: 409, error: 'Deze tafel is intussen niet meer vrij.', staat: true });
  const los = tafels(), mijn = los.eet('T1', 10); los.op(los.eet('T2', 11, { personen: 1 })).customerKey = 'ander'; assert.equal(los.vraag(mijn, 'T1', 11).herhaald, undefined, 'een gewone tafel van een ander lid is niet onze aanvraag'); assert.deepEqual(los.staat(), ['T1 aangevraagd', 'T1 bevestigd', 'T2 bevestigd']);
  w.zetVol(true); assert.deepEqual(w.vraag(ander, 'T2', 12), { status: 409, error: 'Vol.', staat: true }); w.zetVol(false); w.op(ander).status = 'geannuleerd'; assert.deepEqual(w.vraag(ander, 'T2', 12), { status: 409, error: 'Deze reservering is al geannuleerd.' });
});
test('twee gelijke vragen op hetzelfde moment: de opslag weigert de tweede; vragen om iets anders gaan wel samen', () => {
  const { voegVeilig } = require('../server/pg/verzoekmerge'), kopie = x => structuredClone(x);
  for (const [w, naam, eerst, vraag] of [[hotels(), 'verblijven', (w, i) => w.slaap('A', ['r1', 'r2'][i], 10, 12), (w, id, i) => w.vraag(id, ['A:r1', 'A:r2'][i], 13, 15)],
    [tafels(), 'reserveringen', (w, i) => w.eet(['T1', 'T2'][i], 10), (w, id, i) => w.vraag(id, ['T1', 'T2'][i], 11)]]) {
    const ids = [0, 1].map(i => eerst(w, i)), basis = kopie(w.db.data[naam]); let n = 0;
    /* Elk verzoek begint met wat er lag, en ziet de ander niet. Een vers nummer hoort bij een verse aanvraag. */
    const los = i => { const rij = w.db.data[naam]; rij.splice(0, rij.length, ...kopie(basis)); assert.ok(vraag(w, ids[i], i).ok); const na = kopie(rij), nieuw = na.find(x => x.vervangt === ids[i]), was = nieuw.id; nieuw.id = 'vers' + (++n); for (const x of na) if (x.vervangVraag === was) x.vervangVraag = nieuw.id; return na; };
    assert.throws(() => voegVeilig(basis, los(0), los(0), naam), { code: 'PG_REQUEST_CONFLICT' }, naam);
    assert.deepEqual(voegVeilig(basis, los(0), los(1), naam).filter(x => x.vervangt).map(x => x.vervangt).sort(), ids.slice().sort(), naam);
  }
});
test('neemt het lid de andere tijd aan die de zaak voorstelt, dan vervalt de oude tafel; zegt het nee, dan staat die er nog', () => {
  for (const [antwoord, staat] of [[true, ['T1 bevestigd']], [false, ['T1 bevestigd']]]) {
    const w = tafels(), oud = w.eet('T1', 10), nieuw = w.vraag(oud, 'T1', 11).id, zaak = w.vind('T1');
    const uit = require('../server/kern/ervaring/tafeluitzondering')({ reserveringen: () => w.db.data.reserveringen, save: stil, notify: stil, notifySupplier: stil, sseToCustomer: stil, sseToSupplier: stil, nu: () => new Date().toISOString(), naBesluit: w.naBesluit });
    assert.ok(uit.tegenvoorstel(zaak, { manager: true }, nieuw, { tijd: '21:30' }).ok); assert.equal(w.op(oud).status, 'bevestigd', 'een voorstel is nog geen ja');
    assert.ok(uit.tegenvoorstelAntwoord('lid', nieuw, antwoord).ok); assert.deepEqual(w.staat(), staat);
    assert.deepEqual([w.op(oud).status, w.op(nieuw).status, w.op(nieuw).tijd], antwoord ? ['geannuleerd', 'bevestigd', '21:30'] : ['bevestigd', 'geannuleerd', '21:30']);
  }
});
test('heeft het lid op dat moment al een tafel, dan zoekt RTG er geen tweede bij', () => {
  /* elke avond eten: schuift de reis een dag op, dan staat er voor de volgende avond al een */
  const w = tafels(), id = w.eet('T1', 10), elders = w.eet('T6', 11, { tijd: '18:01' }); assert.deepEqual(w.keuzes(id, 11), [], 'ook niet bij een andere zaak, en ook niet binnen twee uur');
  assert.deepEqual(w.vraag(id, 'T1', 11), { status: 409, error: 'Deze tafel is intussen niet meer vrij.', staat: true }); assert.deepEqual(w.keuzes(id, 12), ['T1', 'T2'], 'een dag later wel');
  w.op(elders).tijd = '18:00'; assert.deepEqual(w.keuzes(id, 11), ['T1', 'T2'], 'twee uur ertussen is een andere maaltijd'); w.op(elders).tijd = '21:59'; assert.deepEqual(w.keuzes(id, 11), []); w.op(elders).tijd = '22:00'; assert.equal(w.keuzes(id, 11).length, 2);
  w.op(elders).tijd = '20:00'; for (const s of ['geannuleerd', 'geweigerd', 'verlopen']) { w.op(elders).status = s; assert.equal(w.keuzes(id, 11).length, 2, s); } w.op(elders).status = 'aangevraagd'; assert.deepEqual(w.keuzes(id, 11), []); w.op(elders).customerKey = 'ander'; assert.equal(w.keuzes(id, 11).length, 2, 'andermans tafel telt niet');
  /* had het lid er twee op hetzelfde moment, dan schuiven ze samen op; en de lopende aanvraag voor deze tafel zelf telt niet */
  const t = tafels(), een = t.eet('T1', 10), twee = t.eet('T2', 10, { tijd: '20:30' }); assert.ok(t.vraag(een, 'T1', 11).ok); assert.deepEqual([t.keuzes(een, 11), t.keuzes(twee, 11)], [['T1', 'T2'], ['T2', 'T1']]);
  const derde = t.eet('T1', 9); assert.deepEqual(t.keuzes(derde, 11), [], 'maar een tafel van een andere avond komt er niet bij');
  /* na een nee zoekt RTG ook niet door naast iets dat het lid intussen zelf regelde */
  const z = tafels(), oud = z.eet('T1', 10), n = z.vraag(oud, 'T1', 11).id; z.eet('T6', 11); z.besluit(n, 'geweigerd'); assert.deepEqual([z.staat(), z.berichten], [['T1 bevestigd', 'T6 bevestigd'], ['We vonden geen andere tafel. Uw oude reservering bij Eten T1 staat er nog; pas die zelf aan.']]);
});
test('schoof de reis nog eens op, dan vraagt RTG na een nee niets naast de nieuwe aanvraag', () => {
  /* eerst zei de zaak nee op 10-13; RTG vroeg 11-14; de reis schoof weer op en RTG vroeg 12-15 */
  const w = hotels(), zelf = () => w.berichten.filter(b => /RTG heeft/.test(b[1])).length, eerst = w.slaap('A', 'r1', 10, 13, { wacht: true }), een = w.vraag(eerst, 'A:r1', 11, 14).id; w.op(eerst).status = 'geweigerd'; const twee = w.vraag(een, 'A:r2', 12, 15).id; assert.equal(w.op(twee).vervangt, een);
  w.besluit(een, 'weiger'); assert.deepEqual([w.staat(), zelf()], [['A:r2 aangevraagd'], 0], 'twee huizen die allebei ja zeggen kosten het lid twee keer geld');
  w.besluit(twee, 'weiger'); assert.deepEqual(w.staat(), ['A:r1 aangevraagd'], 'zegt ook die nee, dan zoekt RTG weer door'); assert.deepEqual([w.db.data.verblijven.find(v => v.status === 'aangevraagd').aankomst, zelf()], [D(12), 1]);
  const t = tafels(), start = t.eet('T1', 10, { wacht: true }), a = t.vraag(start, 'T1', 11).id; t.op(start).status = 'geweigerd'; const b = t.vraag(a, 'T1', 12).id; assert.equal(t.op(b).vervangt, a);
  t.besluit(a, 'geweigerd'); assert.deepEqual([t.staat(), t.berichten], [['T1 aangevraagd'], []]); t.besluit(b, 'geweigerd'); assert.deepEqual([t.staat(), t.db.data.reserveringen.at(-1).datum], [['T2 aangevraagd'], D(12)]);
});
test('ligt er een voorstel van de zaak, dan staat die tafel er nog tot het verloopt, en zoekt RTG op uw eigen tijd', () => {
  /* de zaak stelde half tien voor; u vroeg acht uur */
  const stel = (w, id, min) => Object.assign(w.op(id), { status: 'tegenvoorstel', gevraagdeTijd: '20:00', tijd: '21:30', tegenvoorstel: { geldigTot: new Date(Date.now() + min * 60000).toISOString() } });
  const w = tafels(), id = w.eet('T1', 10, { wacht: true }); stel(w, id, 5);
  assert.deepEqual(w.h.opties('lid', id, D(11)).map(o => [o.keuze, o.tijd]), [['T1', '20:00'], ['T2', '20:00']]); assert.deepEqual(w.h.anders('lid', id), [], 'zolang het voorstel loopt is het geen nee');
  const nieuw = w.vraag(id, 'T1', 11); assert.deepEqual([nieuw.ok, w.op(nieuw.id).tijd, w.op(id).status], [true, '20:00', 'tegenvoorstel'], 'het voorstel blijft staan tot de nieuwe er is');
  assert.equal(w.h.eerder('lid', nieuw.id), null, 'een voorstel waar u nog geen ja op zei is geen boeking: daar trekt RTG niets voor in'); w.besluit(nieuw.id, 'bevestigd'); assert.equal(w.op(id).status, 'geannuleerd', 'en bij een ja vervalt het');
  const nam = tafels(), half = nam.eet('T1', 10, { tijd: '21:30', gevraagdeTijd: '20:00' }); assert.deepEqual(nam.h.opties('lid', half, D(11)).map(o => o.tijd), ['21:30', '21:30'], 'nam u half tien aan, dan is dat nu uw tijd');
  /* verlopen: dat is een nee van de zaak, en dan komt er niets in de plaats van iets dat er niet meer is */
  const v = tafels(), weg = v.eet('T1', 10, { wacht: true }); stel(v, weg, -1); assert.deepEqual(v.h.opties('lid', weg, D(11)), []); assert.deepEqual(v.h.anders('lid', weg).map(o => [o.keuze, o.van, o.tijd]), [['T2', D(10), '20:00']], 'een ander adres op de tijd die u vroeg');
  assert.deepEqual(v.vraag(weg, 'T1', 11), { status: 409, error: 'Het voorstel van de zaak is verlopen.' });
  /* een verlopen voorstel op een aanvraag van RTG: de oude tafel telt weer, en de aanvraag loopt niet meer */
  const x = tafels(), oud = x.eet('T1', 10), een = x.vraag(oud, 'T1', 11); stel(x, een.id, 5); assert.deepEqual([x.h.vervangen(oud), x.vraag(oud, 'T1', 11).herhaald], [true, true]); stel(x, een.id, -1);
  assert.deepEqual([x.h.vervangen(oud), x.h.eerder('lid', een.id)], [false, null]); const twee = x.vraag(oud, 'T1', 11); assert.deepEqual([twee.ok, twee.herhaald, x.op(twee.id).tijd], [true, undefined, '20:00']);
  /* verloopt het voorstel voor de tafel die u eerst had, dan valt er niets terug te zetten */
  const y = tafels(), eerst = y.eet('T1', 10, { wacht: true }), erna = y.vraag(eerst, 'T1', 11); stel(y, eerst, -1); assert.equal(y.h.vraag(S, { kenmerk: erna.id, keuze: 'terug' }).error, 'Uw eerdere tafel kan niet meer. Uw aanvraag voor ' + D(11) + ' loopt nog. Kijk bij uw reserveringen.', 'er is niets bevestigd'); assert.equal(y.op(erna.id).status, 'aangevraagd', 'en de lopende aanvraag blijft staan');
  /* maar RTG zoekt wel door, op de tijd die u vroeg, en belooft niet dat de oude er nog staat */
  y.besluit(erna.id, 'geweigerd'); assert.deepEqual([y.staat(), y.db.data.reserveringen.at(-1).tijd, y.berichten], [['T2 aangevraagd'], '20:00', ['Eten T1 kon niet. RTG heeft Eten T2, tafel voor 2 voor u aangevraagd.']]);
  y.besluit(y.db.data.reserveringen.at(-1).id, 'geweigerd'); assert.deepEqual([y.staat(), y.berichten.at(-1)], [[], 'We vonden geen andere tafel. Uw oude reservering bij Eten T1 ging ook niet door.']);
  /* loopt het voorstel nog als er niets anders is, dan heet het een voorstel en geen reservering */
  const z = tafels(), nul = z.eet('T1', 10, { wacht: true }), vraagt = z.vraag(nul, 'T2', 11); stel(z, nul, 5); z.vind('T1').settings = { reservationsOpen: false }; z.besluit(vraagt.id, 'geweigerd'); assert.equal(z.berichten.at(-1), 'We vonden geen andere tafel. Het voorstel van Eten T1 voor ' + D(10) + ' om 21:30 loopt nog.');
});
test('na het besluit over een tafel: ja, nee, en niets meer te vinden', () => {
  const w = tafels(), id = w.eet('T1', 10), n = w.vraag(id, 'T1', 11); w.besluit(n.id, 'bevestigd'); assert.deepEqual(w.staat(), ['T1 bevestigd']); assert.equal(w.op(id).status, 'geannuleerd'); assert.equal(w.h.eerder('lid', n.id), null); assert.match(w.h.vraag(S, { kenmerk: n.id, keuze: 'terug' }).error, /uw eerdere tafel is vervallen/);
  const v = tafels(), oud = v.eet('T1', 10), een = v.vraag(oud, 'T1', 11); v.naBesluit(null); v.besluit(een.id, 'tegenvoorstel'); assert.deepEqual([v.staat(), v.berichten], [['T1 bevestigd'], []], 'een tegenvoorstel is geen nee');
  v.besluit(een.id, 'geweigerd'); assert.deepEqual(v.staat(), ['T1 bevestigd', 'T2 aangevraagd']); assert.equal(v.berichten.at(-1), 'Eten T1 kon niet. RTG heeft Eten T2, tafel voor 2 voor u aangevraagd.');
  const twee = v.db.data.reserveringen.at(-1); assert.deepEqual(twee.vervangGeweigerd, ['T1']); assert.equal(v.h.eerder('lid', een.id), null); v.besluit(twee.id, 'geweigerd'); assert.deepEqual(v.staat(), ['T1 bevestigd']); assert.equal(v.berichten.at(-1), 'We vonden geen andere tafel. Uw oude reservering bij Eten T1 staat er nog; pas die zelf aan.');
  const x = tafels(), weg = x.eet('T1', 10), y = x.vraag(weg, 'T1', 11); x.op(weg).status = 'geannuleerd'; x.besluit(y.id, 'geweigerd'); assert.deepEqual([x.staat(), x.berichten], [[], []], 'zei het lid zelf af, dan zoekt RTG niet door');
  /* geweigerd zonder dat er iets te vervangen was: de keuze is aan het lid */
  const z = tafels(), los = z.eet('T1', 10, { wacht: true }); assert.deepEqual(z.h.anders('lid', los), []); z.op(los).status = 'geweigerd'; assert.deepEqual(z.h.anders('lid', los).map(o => o.keuze), ['T2']); assert.deepEqual(z.keuzes(los, 11), []);
});

test('wie al in zijn oude kamer slaapt krijgt er geen tweede kamer en rekening bij', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 1, 4), p = w.vraag(id, 'C:c', 2, 5); assert.ok(p.ok);
  assert.ok(w.k.verblijfCheckin(w.vind('A'), id, 'x').ok);
  assert.equal(w.op(p.id).status, 'geannuleerd'); assert.match(w.berichten.map(b => b[1]).join(' '), /Uw aanvraag voor Huis C, Kamer c is daarmee vervallen/);
  /* en een aanvraag van voor deze regel, die nog openstaat, kan het huis niet meer bevestigen */
  w.op(p.id).status = 'aangevraagd'; const nee = w.k.verblijfBeslis(w.vind('C'), p.id, 'bevestig');
  assert.deepEqual([nee.status, w.op(p.id).status], [409, 'aangevraagd']); w.besluit(p.id, 'weiger'); assert.equal(w.op(p.id).status, 'geweigerd');
  assert.equal(w.db.data.posSales.C, undefined);
});
test('koos het lid voor dezelfde dagen een andere kamer, dan is dat geen dubbele tik', () => {
  const w = hotels(), id = w.slaap('A', 'r1', 10, 12), een = w.vraag(id, 'A:r1', 11, 13), twee = w.vraag(id, 'C:c', 11, 13);
  assert.deepEqual([twee.herhaald, twee.titel, w.op(een.id).status, w.op(twee.id).status], [undefined, 'Huis C, Kamer c', 'geannuleerd', 'aangevraagd']);
  assert.equal(w.vraag(id, 'C:c', 11, 13).herhaald, true);
  /* zei C nee en vroeg RTG verder, dan is dezelfde tik op C nog steeds dezelfde vraag */
  w.besluit(twee.id, 'weiger'); const nu = w.vraag(id, 'C:c', 11, 13); assert.equal(nu.herhaald, true); assert.notEqual(nu.id, twee.id);
});
