'use strict';
/* HET HANDELINGSSPOOR STAPSGEWIJS (server/pg/spoorstand.js) GEEFT DEZELFDE TEKST ALS DE SAMENVOEGING.

   De maat is het oude pad: een verzoek neemt een kopie van het hele spoor, hangt er zijn regels aan en
   `mergeHandeling` (server/pg/verzoekspoor-handelingen.js) legt dat op wat er nu in de database staat. Het
   nieuwe pad krijgt alleen de tekst uit de database en de losse regels. Hier lopen beide naast elkaar over
   willekeurige reeksen, met een kleine ring zodat de staart er vaak af gaat, en met een tweede "server" die
   zijn stand alleen uit de tekst van de eerste afleidt. Elk verschil in de tekst laat de toets zakken. */
const test = require('node:test');
const assert = require('node:assert/strict');
const keten = require('../server/lib/keten');
const { mergeHandeling } = require('../server/pg/verzoekspoor-handelingen');
const spoorstand = require('../server/pg/spoorstand');

/* Een vaste reeks "willekeurige" getallen: een rode ronde is zo na te spelen. */
function gok(zaad) {
  let s = zaad >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const VREEMD = ['gewoon', 'met "aanhalingstekens"', 'accolade } en { haak ] [', 'komma, komma', 'schuin \\ streep', 'ë ü 日本 😀', ''];
function regel(r, i) {
  const uit = { at: new Date(1798761600000 + i * 1000).toISOString(), wie: 'user-' + Math.floor(r() * 9), methode: 'POST',
    pad: '/api/proef/' + VREEMD[Math.floor(r() * VREEMD.length)], status: 200, afdruk: 'v2:' + Math.floor(r() * 1e9).toString(16) };
  if (r() < 0.3) uit.verzoek = 'vz-' + i;
  if (r() < 0.2) uit.stand = 'vastgelegd';
  return uit;
}

/* Het oude pad, precies zoals een verzoek het doet: een kopie, erin noteren, samenvoegen. */
function oudPad(dbTekst, kernen, max) {
  const hun = dbTekst == null ? [] : JSON.parse(dbTekst);
  const ons = JSON.parse(JSON.stringify(hun));
  for (const kern of kernen) keten.noteerIn(ons, kern, max);
  // twee kanten gelijk aan de basis: de variant van het verzoek is leidend, net als in mergeHandeling
  return JSON.stringify(mergeHandeling(hun, ons, hun));
}

test('dezelfde tekst als het oude pad, over willekeurige reeksen, met een ring en twee servers', () => {
  for (let zaad = 1; zaad <= 60; zaad++) {
    const r = gok(zaad), max = 3 + Math.floor(r() * 9);
    const a = spoorstand.maak(), b = spoorstand.maak();
    let db = null, i = 0;
    for (let stap = 0; stap < 60; stap++) {
      const server = r() < 0.5 ? a : b;
      const kernen = Array.from({ length: 1 + Math.floor(r() * 3) }, () => regel(r, i++));
      const verwacht = oudPad(db, kernen, max);
      const uit = server.schrijf(db, kernen, null, max);
      assert.equal(uit.dbJson, verwacht, 'zaad ' + zaad + ', stap ' + stap);
      assert.deepEqual(uit.waarde, JSON.parse(verwacht));
      if (r() < 0.85) { uit.vast(); db = uit.dbJson; }   // de rest draait terug: de database houdt wat er stond
      assert.equal(keten.verifieer(JSON.parse(db || '[]')).ok, true);
      if (r() < 0.3) assert.deepEqual((r() < 0.5 ? a : b).lees(db), JSON.parse(db || '[]'));
    }
  }
});

test('de stand volgt een andere server zonder alles opnieuw te ontleden, en valt terug als de tekst niet past', () => {
  const a = spoorstand.maak(), b = spoorstand.maak(), r = gok(7);
  let db = null;
  for (let i = 0; i < 40; i++) { const uit = a.schrijf(db, [regel(r, i)], null, 25); uit.vast(); db = uit.dbJson; }
  b.lees(db);
  const eerst = b.stand();
  for (let i = 40; i < 50; i++) { const uit = a.schrijf(db, [regel(r, i)], null, 25); uit.vast(); db = uit.dbJson; }
  b.lees(db);
  const daarna = b.stand();
  assert.equal(daarna.snel, true);
  assert.equal(daarna.rijen.length, 25);
  // de rijen die bleven zijn DEZELFDE objecten: zij zijn niet opnieuw ontleed
  assert.equal(daarna.rijen[10], eerst.rijen[0]);
  assert.deepEqual(daarna.rijen, JSON.parse(db));

  // een tekst die nergens op past (een regel midden in het spoor veranderd) gaat het lange pad, en dat ziet de breuk
  const vals = JSON.parse(db);
  vals[12].wie = 'iemand-anders';
  assert.throws(() => b.schrijf(JSON.stringify(vals), [regel(r, 99)], null, 25), (e) => e.code === 'PG_AUDIT_KETEN_GEBROKEN');
  // en daarna werkt de echte tekst weer gewoon
  const goed = b.schrijf(db, [regel(r, 100)], null, 25);
  assert.equal(goed.dbJson, oudPad(db, [JSON.parse(goed.dbJson)[0]].map(({ hash, vorige, nr, ...kern }) => kern), 25));
});

test('een regel die iemand aan de KOP in de database vervalst, wordt bij het volgen nagerekend', () => {
  const a = spoorstand.maak(), b = spoorstand.maak(), r = gok(11);
  let db = null;
  for (let i = 0; i < 6; i++) { const uit = a.schrijf(db, [regel(r, i)], null, 50); uit.vast(); db = uit.dbJson; }
  b.lees(db);
  const rijen = JSON.parse(db);
  // een nieuwe regel erbij waarvan de inhoud niet bij zijn hash past
  const nep = { ...keten.hangAan(rijen, regel(r, 7)), wie: 'vervalst' };
  assert.throws(() => b.schrijf(JSON.stringify([nep, ...rijen]), [regel(r, 8)], null, 50), (e) => e.code === 'PG_AUDIT_KETEN_GEBROKEN');
});

test('een tekst die niet van JSON.stringify komt, en regels van voor de keten: het lange pad, dezelfde uitkomst', () => {
  const r = gok(3);
  const oud = [{ at: '2026-01-01T00:00:00.000Z', wie: 'user-1', methode: 'POST', pad: '/api/oud', status: 200, afdruk: '' }];
  for (const tekst of [JSON.stringify(oud), '[ ]', JSON.stringify(oud, null, 1)]) {
    const s = spoorstand.maak(), kernen = [regel(r, 1), regel(r, 2)];
    const uit = s.schrijf(tekst, kernen, null, 10);
    assert.equal(uit.dbJson, oudPad(tekst, kernen, 10));
  }
  assert.throws(() => spoorstand.maak().schrijf('{"geen":"lijst"}', [regel(r, 3)], null, 10), (e) => e.code === 'PG_REQUEST_CONFLICT');
});

test('niets erbij is niets veranderd, en een lege database begint gewoon', () => {
  const s = spoorstand.maak(), r = gok(5);
  const eerste = s.schrijf(null, [regel(r, 0)], null, 10);
  eerste.vast();
  assert.equal(JSON.parse(eerste.dbJson).length, 1);
  assert.equal(JSON.parse(eerste.dbJson)[0].nr, 1);
  assert.equal(s.schrijf(eerste.dbJson, [], null, 10).dbJson, eerste.dbJson);
});
