'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { werkVeld } = require('../server/bedrijf/gebeurtenis');
const { rechtenVan } = require('../server/bedrijf/rollen-beleid');
test('alleen de startdatum wijzigen wordt opgeslagen en gejournaliseerd', () => {
  const w = {}, lid = { id: 'L', rollen: [{ id: 'medewerker', van: null, tot: null }] };
  const c = { actor: 'Beheerder', bron: 'werk/rollen', reden: 'Begint later' };
  const uit = werkVeld(w, 'lid', lid, { rollen: [{ id: 'medewerker', van: '2026-12-10', tot: null }] }, c);
  assert.equal(uit.gewijzigd, 1);
  assert.deepEqual(rechtenVan(lid, '2026-12-09'), []);
  assert.ok(rechtenVan(lid, '2026-12-10').length > 0);
  assert.equal(uit.gebeurtenissen[0].van.rollen, 'medewerker');
  assert.equal(uit.gebeurtenissen[0].naar.rollen, 'medewerker>2026-12-10');
  const aantal = w.gebeurtenissen.length;
  assert.equal(werkVeld(w, 'lid', lid, { rollen: [{ ...lid.rollen[0], at: 'later' }] }, c).gewijzigd, 0);
  assert.equal(w.gebeurtenissen.length, aantal, 'administratieve tijdstempel maakt geen toegangswijziging');
  assert.equal(werkVeld(w, 'lid', lid, { rollen: [{ id: 'medewerker', van: null, tot: null }] }, c).gewijzigd, 1);
  assert.ok(rechtenVan(lid, '2026-12-09').length > 0, 'startvenster bewust opheffen werkt ook');
});
