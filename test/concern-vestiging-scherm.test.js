/* TWEE VAKKEN VAN HET CONCERN-SCHERM ALS EEN ZAAK NIET MEER MEETELT.

   De eigenaar is als beheerder weggehaald; de server zet dan `vervallen` op die zaak
   (server/kern/concern/vestigingzaak.js). Het scherm moet dat zeggen, en mag geen knop
   tonen die de server toch weigert. De gewone weg loopt concern-scherm.e2e.js in een
   echte browser; hier draaien de echte bestanden zonder, want `vak` maakt alleen tekst. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const venster = {};
for (const f of ['concern-inhaal.js', 'concern-vestigingen.js'])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', f), 'utf8'), { window: venster });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const weg = { code: 'GLAS', naam: 'Glashelder', vervallen: { kort: 'Kort.', uitleg: 'U staat er <b>niet meer</b> als beheerder.', hoe: 'Maak de koppeling los.' } };
const goed = { code: 'BAKKER', naam: 'De Bakker' };
const plek = (...units) => [{ id: 'ves-1', naam: 'Kade', open: true, units, bedrijfsprofiel: { versie: 'v1' } }];

test('dienstverbanden inhalen: een zaak die niet meer meetelt krijgt geen knop, en alleen zo een geen vak', () => {
  const knoppen = (v) => [...venster.ConcernInhaal.vak(v, esc).matchAll(/data-inhaal-code="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(knoppen(plek(weg, goed)), ['BAKKER']);
  assert.deepEqual(knoppen(plek({ ...weg, vervallen: undefined }, goed)), ['GLAS', 'BAKKER'], 'tegenproef: telt zij mee, dan staat zij er');
  assert.equal(venster.ConcernInhaal.vak(plek(weg), esc), '');
});

test('de vestiging zegt waarom de zaak niet meer meetelt, en losmaken kan nog', () => {
  const html = venster.ConcernVestigingen.vak(plek(weg, goed), [], esc);
  assert.match(html, /niet meer&lt;\/b> als beheerder\. Maak de koppeling los\./, 'met de tekst van de server, en die als tekst');
  assert.deepEqual([...html.matchAll(/data-zaak-los="([^"]+)"/g)].map((m) => m[1]), ['GLAS', 'BAKKER']);
  assert.equal(html.split('Maak de koppeling los.').length, 2, 'alleen bij de zaak die het betreft');
});
