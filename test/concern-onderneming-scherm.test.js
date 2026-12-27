/* HET VAK "ONDERNEMING EN ZAAK" OP HET CONCERN-SCHERM: wat wordt er aangeboden, en aan wie?

   De keten zelf (aanwijzen, bevestigen, koppelen) loopt test/werkuitgaven.e2e.js in een
   echte browser. Hier staan de standen die je daar niet even naspeelt: een zaak die al
   ergens aan hangt, iemand zonder zaak, een oud-beheerder, en een onderneming van een
   ander. Het echte scherm-bestand draait, zonder browser: `vak` maakt alleen tekst. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const venster = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', 'concern-onderneming.js'), 'utf8'), { window: venster });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const vak = (e, mijn) => venster.ConcernOnderneming.vak(e, mijn, esc);
const keuzes = (html) => [...html.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);

const E = { id: 'ent-1', onderneming: 'ond-1' };
const zonderZaak = { id: 'ond-1', naam: 'Mijn Bedrijf', zaak: null };
const ZAKEN = [{ code: 'KIKUNOI', naam: 'Kikunoi' }, { code: 'HOSHI', naam: 'Hoshi' }];

test('1. een zaak die al bij een van uw ondernemingen hoort, wordt niet nog eens aangeboden', () => {
  const ander = { id: 'ond-2', naam: 'Tweede Bedrijf', zaak: { code: 'KIKUNOI' } };
  const html = vak(E, { ondernemingen: [zonderZaak, ander], zaken: ZAKEN });
  assert.deepEqual(keuzes(html), ['HOSHI']);
  assert.deepEqual(keuzes(vak(E, { ondernemingen: [zonderZaak], zaken: ZAKEN })), ['KIKUNOI', 'HOSHI'], 'tegenproef: vrij staan ze er allebei');
});

test('2. wie geen vrije zaak beheert, leest hoe hij er een aanvraagt en krijgt geen lege keuzelijst', () => {
  const html = vak(E, { ondernemingen: [zonderZaak], zaken: [] });
  assert.match(html, /nog geen zaak/); assert.match(html, /Vraag uw zaak aan op Mijn onderneming/);
  assert.doesNotMatch(html, /data-keten-knop/);
});

test('3. een oud-beheerder leest waarom de zaak weg is, en wordt niet naar een aanvraag gestuurd', () => {
  const o = { ...zonderZaak, zaakVervallen: { uitleg: 'U staat niet meer als beheerder bij <b>Kikunoi</b>.', hoe: 'Vraag een beheerder.' } };
  const html = vak(E, { ondernemingen: [o], zaken: [] });
  assert.match(html, /niet meer gekoppeld/); assert.match(html, /niet meer als beheerder bij &lt;b>Kikunoi/); assert.match(html, /Vraag een beheerder\./);
  assert.doesNotMatch(html, /Vraag uw zaak aan|nog geen zaak|data-keten-knop/);
  assert.deepEqual(keuzes(vak(E, { ondernemingen: [o], zaken: [ZAKEN[1]] })), ['HOSHI'], 'een andere zaak die hij wel beheert, kan nog');
});

test('4. staat er een onderneming van een ander, dan staat er geen naam en geen knop', () => {
  const html = vak({ id: 'ent-1', onderneming: 'ond-vreemd' }, { ondernemingen: [zonderZaak], zaken: ZAKEN });
  assert.match(html, /niet op uw naam staat/);
  assert.doesNotMatch(html, /ond-vreemd|data-keten-knop/);
});

test('5. lukt het laden niet, dan zegt het vak dat, en niet dat u niets heeft', () => {
  assert.match(vak(E, null), /konden niet worden geladen/);
  assert.equal(vak(null, null), '');
});
