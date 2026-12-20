'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const maak = (db, save = () => {}) => require('../server/kern/rtmail')({ db, save, crypto, integriteitSleutel: Buffer.alloc(32, 1) });
const input = { van: 'gever@rtmail', naar: 'klant@rtmail', onderwerp: 'Herinnering', tekst: 'EUR 12.34', soort: 'factuur-herinnering', bron: 'lid' };
const sleutel = 'factuurherinnering:' + 'a'.repeat(64);
test('RTMail legt één bericht vast en herhaalt dezelfde ontvangst na herladen of berichtvernietiging', () => {
  const db = { data: {} }, r = maak(db); let haken = 0; r.zetNaBezorging(() => { haken++; });
  r.zetAdresOplosser(() => 'echteklant@rtmail');
  const eerste = r.stuurEenmaal(input, sleutel); assert.equal(eerste.naar, 'echteklant@rtmail'); assert.equal(eerste.ok, true);
  assert.deepEqual(r.stuurEenmaal(input, sleutel), eerste); assert.equal(haken, 1); assert.equal(r.postvak('echteklant@rtmail').length, 1);
  assert.equal(r.postvak('echteklant@rtmail')[0].veiligheid.integriteit, 'ongeschonden');
  assert.deepEqual(maak(db).stuurEenmaal(input, sleutel), eerste);
  db.data.rtmail.berichten = [];
  assert.deepEqual(maak(db).stuurEenmaal(input, sleutel), eerste); assert.equal(db.data.rtmail.berichten.length, 0);
});
test('de ontvangst staat vóór save en regels; een fout of recursieve retry maakt geen dubbele post', () => {
  const db = { data: {} }; let fout = true;
  const r = maak(db, () => { if (fout) throw Error('schrijffout'); });
  assert.throws(() => r.stuurEenmaal(input, sleutel), /schrijffout/); fout = false;
  const herhaald = r.stuurEenmaal(input, sleutel); assert.equal(herhaald.ok, true); assert.equal(r.postvak(input.naar).length, 1);
  r.zetNaBezorging(() => assert.equal(r.stuurEenmaal(input, sleutel + 'b').ok, true));
  assert.equal(r.stuurEenmaal(input, sleutel + 'b').ok, true); assert.equal(r.postvak(input.naar).length, 2);
});
test('inhoudconflict, ongeldige bestemming en bewaarlimiet leveren geen nieuwe post', () => {
  const db = { data: {} }, r = maak(db); r.stuurEenmaal(input, sleutel);
  assert.equal(r.stuurEenmaal({ ...input, tekst: 'Anders' }, sleutel).status, 409);
  assert.ok(r.stuurEenmaal({ ...input, naar: '' }, sleutel + 'b').error);
  assert.equal(r.stuurEenmaal(input, '__proto__').status, 400);
  assert.equal(Object.keys(db.data.rtmail.afleveringen).length, 1); assert.equal(r.postvak(input.naar).length, 1);
  db.data.rtmail.afleveringen = Object.fromEntries(Array.from({ length: 20000 }, (_, i) => ['k' + i, {}]));
  assert.equal(r.stuurEenmaal(input, sleutel + 'c').status, 429); assert.equal(r.postvak(input.naar).length, 1);
});
