'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maakZaken = require('../server/kern/service/zaak');

function wereld(nummers) {
  const db = { data: {} }; let saves = 0, draws = 0;
  const crypto = { randomBytes(n) {
    assert.equal(n, 12, 'nieuwe zaaknummers gebruiken 96 willekeurige bits');
    return Buffer.from(nummers[Math.min(draws++, nummers.length - 1)].repeat(4), 'hex');
  } };
  const maak = () => maakZaken({ db, save: () => ++saves, crypto });
  return { db, maak, get saves() { return saves; }, get draws() { return draws; } };
}
const open = (zaken, melder) => zaken.open({ melder, titel: 'Hulp bij mijn reis' });

test('een botsend zaaknummer overschaduwt nooit een bestaande hulpvraag', () => {
  const w = wereld(['123456', '123456', 'abcdef']), zaken = w.maak();
  const a = open(zaken, 'user-1'), b = open(zaken, 'user-2');
  assert.equal(a.ok, true); assert.equal(b.ok, true);
  assert.match(a.zaak.id, /^SUP-[0-9A-F]{24}$/);
  assert.notEqual(a.zaak.id, b.zaak.id, 'een bestaande klantenzaak mag niet door een gelijk zaaknummer worden overschaduwd');
  assert.equal(zaken.vind(a.zaak.id).melder, 'user-1');
  assert.equal(zaken.vind(b.zaak.id).melder, 'user-2');
  assert.equal(zaken.vind(a.zaak.id.toLowerCase()).id, a.zaak.id);
  assert.equal(w.saves, 2);
});

test('de nummercontrole leest de gedeelde actuele collectie, ook na opnieuw bedraden', () => {
  const w = wereld(['123456', '123456', 'abcdef']);
  const eerste = w.maak(), tweede = w.maak();
  const a = open(eerste, 'user-1');
  const b = open(tweede, 'user-2');
  assert.notEqual(a.zaak.id, b.zaak.id);
  assert.equal(tweede.vind(a.zaak.id).melder, 'user-1');
  assert.equal(w.db.data.serviceZaken.length, 2);
});

test('een vastgelopen nummerbron weigert begrensd en verandert geen bestaande zaak', () => {
  const w = wereld(['123456']), zaken = w.maak();
  open(zaken, 'user-1');
  const voor = JSON.stringify(w.db.data), saves = w.saves;
  const mislukt = open(zaken, 'user-2');
  assert.equal(mislukt.status, 503);
  assert.match(mislukt.error, /zaaknummer/);
  assert.ok(w.draws > 1 && w.draws <= 65, 'een defecte nummerbron veroorzaakt geen onbegrensde lus');
  assert.equal(JSON.stringify(w.db.data), voor);
  assert.equal(w.saves, saves);
});

test('ongeldige invoer vraagt geen nummer en maakt geen opslag aan', () => {
  const w = wereld(['123456']), zaken = w.maak();
  assert.equal(zaken.open({ melder: 'user-1', titel: '' }).status, 400);
  assert.equal(w.draws, 0); assert.equal(w.saves, 0); assert.deepEqual(w.db.data, {});
});

test('bestaande korte verwijzingen blijven de oorspronkelijke zaak openen', () => {
  const w = wereld(['123456', 'abcdef']), zaken = w.maak();
  open(zaken, 'user-1');
  w.db.data.serviceZaken[0].id = 'SUP-123456';
  const oud = JSON.stringify(w.db.data.serviceZaken[0]);
  const nieuw = open(zaken, 'user-2');
  assert.equal(nieuw.ok, true);
  assert.equal(JSON.stringify(zaken.vind('sup-123456')), oud);
  assert.equal(zaken.vind(nieuw.zaak.id).melder, 'user-2');
});
