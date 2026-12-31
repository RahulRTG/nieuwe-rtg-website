/* HET LEERDOSSIER BIJ DE EIGEN INGANG (besluit eigenaar, 30 december 2026): de jongere kiest
   meenemen of wissen; wat de school bewaart blijft (server/foundation/gezinachttien-leer.js). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('./lib/achttien-school-fixture');
let f;
const paspoort = token => f.ok('/api/rtf/leerling/paspoort', { code: f.gezin.code, token });
test.before(async () => {
  f = await maak('leerdossier', { kinderen: ['Noor', 'Daan'], voor: async f => {
    for (const k of Object.values(f.kind)) {
      const wie = { code: f.gezin.code, token: k.token };
      await f.ok('/api/rtf/leerling/inschrijf', { ...wie, fase: 'havo' });
      await f.ok('/api/rtf/leerling/examen', { ...wie, fase: 'havo' });
      await f.ok('/api/foundation/school/cijfer/geef', { ...f.L, leerling: f.gezin.code + ':' + k.id, vak: 'Wiskunde', cijfer: 8, omschrijving: 'SO' });
    }
  } });
});
test.after(() => f && f.klaar());
const cijfers = async id => (await f.ok('/api/foundation/school/klas', f.L)).cijfers.filter(c => c.leerling === f.gezin.code + ':' + id).length;

test('1. het scherm noemt het leerdossier en de school die zelf bewaart; wissen wist alleen het eigen deel', async () => {
  const j = await f.volwassen('Noor');
  const b = await f.ok('/api/rtf/eigen-ingang/bekijk', { uitnodiging: j.uitnodiging }, j.token);
  assert.ok(b.stukken.find(s => s.id === 'leerdossier').aantal > 0);
  assert.deepEqual(b.scholen, ['Het Baken']);
  assert.equal((await f.post('/api/rtf/eigen-ingang/kies', { uitnodiging: j.uitnodiging, wissen: ['constructor'], akkoord: true }, j.token)).status, 400);
  assert.ok((await f.ok('/api/rtf/eigen-ingang/bekijk', { uitnodiging: j.uitnodiging }, j.token)).stukken.find(s => s.id === 'leerdossier').aantal > 0, 'een geweigerde keuze wist niets');
  const uit = await Promise.all([1, 2].map(() => f.post('/api/rtf/eigen-ingang/kies', { uitnodiging: j.uitnodiging, wissen: ['leerdossier'], akkoord: true }, j.token)));
  assert.equal(uit.filter(r => r.status === 200).length, 1, 'een keer: ' + JSON.stringify(uit.map(r => r.body)));
  const s = await f.ok('/api/rtf/eigen-gezin/sessie', {}, j.token);
  // ZAKT OP: kies() zonder leer.wis
  assert.equal((await paspoort(s.token)).fase, null);
  assert.equal((await f.post('/api/rtf/leerling/examen-antwoord', { code: f.gezin.code, token: s.token, nr: 1, antwoord: 'x' })).status, 400, 'geen open examen meer');
  assert.equal(await cijfers(f.kind.Noor.id), 1, 'het cijfer staat nog bij de school');
});

test('2. meenemen: alles staat er nog, en vertrekt hij later, dan houdt de school haar deel', async () => {
  const j = await f.volwassen('Daan');
  await f.ok('/api/rtf/eigen-ingang/kies', { uitnodiging: j.uitnodiging, wissen: [], akkoord: true }, j.token);
  const s = await f.ok('/api/rtf/eigen-gezin/sessie', {}, j.token);
  assert.equal((await paspoort(s.token)).fase.id, 'havo');
  assert.notEqual((await f.post('/api/rtf/leerling/examen-antwoord', { code: f.gezin.code, token: s.token, nr: 1, antwoord: 'x' })).status, 400, 'het open examen loopt door');
  await f.ok('/api/privacy/delete', {}, j.token);
  assert.equal(await cijfers(f.kind.Daan.id), 1);
});

test('3. lukt het wissen niet meteen, dan blijft het vinkje staan en doet de ronde het', async () => {
  const F = { bijles: { 'gezin:AAAAAA:p': { beurten: [1] } } }, p = { id: 'p', leerWis: true }, g = { code: 'AAAAAA' };
  const leer = require('../server/foundation/gezinachttien-leer')({ F: () => F, save() {} });
  assert.equal(leer.wis(g, p), false); assert.equal(p.leerWis, true);
  const weg = [], doe = naam => h => weg.push(naam + h);
  leer.setLeer(() => ({ onderwijs: { wisPaspoort: doe('a ') }, leerstof: { wisOefening: doe('b ') }, vervolg: { wisExamens: doe('c ') }, bijles: { wisGesprek: doe('d ') } }));
  assert.equal(leer.wis(g, p), true); assert.equal(p.leerWis, undefined);
  assert.deepEqual(weg, ['a rtf:AAAAAA:p', 'b rtf:AAAAAA:p', 'c rtf:AAAAAA:p', 'd lid:rtf:AAAAAA:p']); assert.deepEqual(F.bijles, {});
});
