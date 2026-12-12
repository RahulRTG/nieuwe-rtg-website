'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');

test('Office-overzicht leest een leeg huis zonder documentenopslag te scheppen', () => {
  const db = { data: {} };
  const basis = require('../server/kern/office/basis').maakBasis({ db, crypto, codenaamVan: () => 'Lid' });
  const docs = require('../server/kern/office/docs')({ save: () => assert.fail('geen save'), schoon: String }, basis);
  assert.deepEqual(docs.officeMijn('lid').docs, []);
  assert.deepEqual(db.data, {});
});

test('bestandenprojectie schept niets en ruimt geen prullenbak op; quotum telt versies mee', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bestanden-lezen-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = { data: {} };
  const bestanden = require('../server/kern/bestanden').maakBestanden({ db, dir, crypto,
    bijeen: () => assert.fail('geen schrijfbundel in projectie'), inBundel: () => false,
    save: () => assert.fail('geen save in projectie'), schoon: String, codenaamVan: () => 'Lid' });
  assert.deepEqual(bestanden.bestandenLijst('lid', { alleenLezen: true }).items, []);
  assert.deepEqual(db.data, {});
  db.data.bestanden = { 'lid:lid': { mappen: [], items: [{ id: 'oud', naam: 'Oud',
    bytes: 3, weg: true, wegOp: '2020-01-01', versies: [{ bytes: 7 }] }] } };
  const voor = JSON.stringify(db.data);
  const uit = bestanden.bestandenLijst('lid', { alleenLezen: true });
  assert.equal(uit.gebruik, 10); assert.equal(uit.items.length, 1);
  assert.equal(JSON.stringify(db.data), voor);
});
