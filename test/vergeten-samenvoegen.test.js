/* EEN WISSING DIE LANDT NAAST WAT EEN ANDER SCHREEF (server/pg/verzoekmerge-wissing.js).

   "Verwijder mijn gegevens" werd op PostgreSQL geweigerd zodra iemand anders op dat moment een
   verblijf boekte of iets bij een zaak veranderde: de gewone samenvoeging weigert elke lijst
   zonder `id` op de rijen. Hier staat wat een wissing meer mag, en wat ook voor haar botst. De
   gewone regel blijft voor alle andere verzoeken gelden; dat staat er steeds naast. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { voegVeilig } = require('../server/pg/verzoekmerge');
const { voegWissingSamen } = require('../server/pg/verzoekmerge-wissing');

const WILMA = { key: 'user-7', codenaam: 'Amberen Vos 1A2B' }, WEG = '(verwijderd)';
const wis = (basis, ons, hun) => voegWissingSamen(basis, ons, hun, 'proef', WILMA);
const botst = (doe) => assert.throws(doe, { code: 'PG_REQUEST_CONFLICT' });
const gewoonBotst = (b, o, h) => botst(() => voegVeilig(b, o, h, 'proef'));
const verblijf = (ref, gast, extra = {}) => ({ ref, gast, status: 'bevestigd', ...extra });

test('een ander boekt een verblijf terwijl Wilma zich laat wissen: beide landen', () => {
  const voor = [verblijf('T1', WILMA.codenaam), verblijf('T2', 'Karel')];
  const ons = [verblijf('T1', WEG, { status: 'vervallen' }), verblijf('T2', 'Karel')];
  const hun = [verblijf('T3', 'Bram'), ...voor];
  gewoonBotst(voor, ons, hun);
  const beelden = JSON.stringify([voor, ons, hun]);
  assert.deepEqual(wis(voor, ons, hun), [verblijf('T3', 'Bram'), ...ons]);
  assert.equal(JSON.stringify([voor, ons, hun]), beelden, 'geen van de invoerbeelden verandert');
});

test('een ander wijzigt een andere rij, of een ander veld van dezelfde rij', () => {
  const zaken = [{ code: 'A', gasten: [{ wie: WILMA.key }], open: true }, { code: 'B', open: true }];
  const ons = [{ code: 'A', gasten: [], open: true }, { code: 'B', open: true }];
  const hun = [{ code: 'A', gasten: [{ wie: WILMA.key }], open: false }, { code: 'B', open: false }];
  gewoonBotst(zaken, ons, hun);
  assert.deepEqual(wis(zaken, ons, hun), [{ code: 'A', gasten: [], open: false }, { code: 'B', open: false }]);
});

test('raken beide hetzelfde veld, of haalt Wilma weg wat een ander net veranderde, dan botst het', () => {
  const voor = [verblijf('T1', WILMA.codenaam)];
  botst(() => wis(voor, [verblijf('T1', WEG, { status: 'vervallen' })], [verblijf('T1', WILMA.codenaam, { status: 'ingecheckt' })]));
  botst(() => wis(voor, [], [verblijf('T1', WILMA.codenaam, { status: 'ingecheckt' })]));
  assert.deepEqual(wis(voor, [], [verblijf('T2', 'Bram'), ...voor]), [verblijf('T2', 'Bram')]);
  // haalde een ander de rij helemaal weg, dan blijft hij weg
  assert.deepEqual(wis([...voor, verblijf('T2', 'Bram')], [verblijf('T1', WEG), verblijf('T2', 'Bram')], [verblijf('T2', 'Bram'), verblijf('T3', 'Karel')]),
    [verblijf('T2', 'Bram'), verblijf('T3', 'Karel')]);
});

test('rijen zonder eigen nummer: op inhoud, op hun plek', () => {
  const w = { naam: WILMA.codenaam, tekst: 'hallo' }, x = { naam: 'Bram', tekst: 'dag' }, y = { naam: 'Karel', tekst: 'hoi' };
  const zonder = { naam: WEG, tekst: 'hallo' }, regel = { tekst: 'een lid liet zijn gegevens verwijderen' };
  gewoonBotst([w, x], [zonder, x], [w, x, y]);
  assert.deepEqual(wis([w, x], [zonder, x], [w, x, y]), [zonder, x, y], 'geredigeerd, en de nieuwe rij staat er nog');
  assert.deepEqual(wis([w, x], [x], [w, x, y]), [x, y], 'weggehaald');
  assert.deepEqual(wis([w, x], [zonder, x, regel], [w, x, y]), [zonder, x, y, regel], 'een regel erbij komt achteraan');
  assert.deepEqual(wis([x, w], [regel, x, zonder], [y, x, w]), [regel, y, x, zonder], 'of vooraan, zoals zij hem zette');
  assert.deepEqual(wis(['a', WILMA.key, 'b'], ['a', 'b'], ['a', WILMA.key, 'b', 'c']), ['a', 'b', 'c'], 'ook kale teksten');
  botst(() => wis([w, x], [zonder, x], [{ ...w, tekst: 'hallo daar' }, x]));
  botst(() => wis([w, x], [x], [x, y]));
});

test('twee leden wissen zich tegelijk: hun rijen worden gelijk, en geen van beide verdwijnt', () => {
  const w = { naam: WILMA.codenaam }, k = { naam: 'Karel' }, leeg = { naam: WEG };
  assert.deepEqual(wis([w, k], [leeg, k], [w, leeg]), [leeg, leeg]);
  assert.deepEqual(wis([w, k, leeg], [leeg, k, leeg], [w, leeg, leeg]), [leeg, leeg, leeg]);
});

test('hetzelfde getal aan beide kanten is niet hetzelfde: twee stukken terug in de verkoop is twee erbij', () => {
  const rij = (voorraad, naam = 'jas') => [{ code: 'A', artikelen: [{ naam, varianten: [{ vsku: 'V1', voorraad }] }] }];
  botst(() => wis(rij(3), rij(4), rij(4)));
  botst(() => wis({ teller: 3, a: 1 }, { teller: 4, a: 1 }, { teller: 4, a: 2 }));
  assert.deepEqual(wis(rij(3), rij(4), [...rij(3), { code: 'B' }]), [...rij(4), { code: 'B' }], 'alleen de wissing telde');
  assert.deepEqual(wis({ stand: 'open' }, { stand: 'dicht' }, { stand: 'dicht' }), { stand: 'dicht' }, 'een woord wel');
});

test('schreef een ander hem er intussen weer in, dan botst het en neemt de tweede poging dat mee', () => {
  const voor = [{ id: 1, tekst: 'aan ' + WILMA.codenaam }], ons = [{ id: 1, tekst: 'aan ' + WEG }];
  for (const rij of [{ id: 2, tekst: 'Dag ' + WILMA.codenaam + ', dat kan.' }, { id: 2, wie: WILMA.key }, { id: 2, wie: 'lid:user-7' }])
    botst(() => wis(voor, ons, [...voor, rij]));
  for (const rij of [{ id: 2, wie: 'user-77' }, { id: 2, tekst: 'Dag Amberen Vos 9C8D' }])
    assert.deepEqual(wis(voor, ons, [...voor, rij]), [...ons, rij], 'wie alleen op hem lijkt, houdt niets tegen');
  // laat een wissing hem ergens met opzet staan (een bestelling, met de reden erbij), dan houdt dat haar niet tegen
  const orders = [{ id: 1, key: WILMA.key, tel: '06' }];
  assert.deepEqual(wis(orders, [{ id: 1, key: WILMA.key, tel: null }], [...orders, { id: 2, key: 'user-8' }]),
    [{ id: 1, key: WILMA.key, tel: null }, { id: 2, key: 'user-8' }]);
});

/* In opgeslagen tekst staat een regeleinde als twee tekens, en de n telde als letter voor de naam. */
test('ook een naam die op een nieuwe regel begint, wordt gezien', () => {
  const voor = [{ id: 1, tekst: 'aan ' + WILMA.codenaam }], ons = [{ id: 1, tekst: 'aan ' + WEG }];
  for (const begin of ['Dag,\n', 'Dag,\r\n', 'naam:\t', '\u0001', 'over "', 'map\\', '']) {
    botst(() => wis(voor, ons, [...voor, { id: 2, tekst: begin + WILMA.codenaam + ', dat kan.' }]));
  }
  const ander = { id: 2, tekst: 'Dag,\nZ' + WILMA.codenaam + ' en ' + WILMA.codenaam + '9' };
  assert.deepEqual(wis(voor, ons, [...voor, ander]), [...ons, ander], 'wie er alleen op lijkt niet, ook niet na een regeleinde');
});

test('een lijst met `id` gaat zoals hij ging, ook als de wissing hem anders legt', () => {
  const [a, b, c] = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(wis([a, b], [b, a], [a, b, c]).map((x) => x.id).sort(), [1, 2, 3]);
  assert.deepEqual(wis(['a', 'b'], ['b', 'a'], ['a', 'b', 'c']), ['b', 'a', 'c']);
  botst(() => wis(['a', 'b', 'c'], ['c', 'a'], ['a', 'b', 'c', 'd'])); // hier is niet te zeggen wat waar hoort
  // een lid zonder codenaam breekt niets
  assert.deepEqual(voegWissingSamen([a], [], [a, b], 'proef', { key: 'user-7', codenaam: null }), [b]);
});
