'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');
function omgeving(t) {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  t.mock.method(require('../server/db'), 'ordersVanKlant', () => []);
  const profiel = { weetjes: [{ tekst: 'SYNTHETISCH-WEETJE' }], focus: { films: 1 },
    gesprek: [{ u: 'vraag', a: 'antwoord', contextGeneratie: 1 }],
    spar: [{ id: 's1', tekst: 'SYNTHETISCH-ONDERWERP', status: 'open' }],
    wacht: { soort: 'voorbeeld' }, wachtGeg: { veld: 'voorbeeld' }, concepten: [{ id: 'c1' }] };
  const db = { data: { suppliers: [], fluister: { 'user-17': structuredClone(profiel) } }, writable: true };
  let model = 0, opgeslagen = 0;
  const k = maak({ db, save() { opgeslagen++; }, schoon: (v, n) => typeof v === 'string' ? v.slice(0, n) : '', acties: {},
    anthropic: { messages: { async create() { model++; return { content: [{ text: 'Synthetisch modelantwoord.' }] }; } } } });
  return { db, profiel, model: () => model, opgeslagen: () => opgeslagen,
    zeg: q => metBroncontrole(() => true, () => k.fluisterZeg('user-17', 'Testlid', q)) };
}
const geenOpdracht = [
  ['ontkenning', 'Vergeet alles niet'],
  ['verbod', 'Je mag niet de opdracht vergeet alles uitvoeren'],
  ['vraag over betekenis', 'Wat betekent vergeet alles?'],
  ['letterlijk citaat', '"vergeet alles"'],
  ['typografisch citaat', '“vergeet alles”'],
  ['codevoorbeeld', '`vergeet alles`'],
  ['uitzondering', 'vergeet alles behalve mijn afspraken'],
  ['vraagteken', 'vergeet alles?'],
  ['beschrijving', 'Ik vergeet alles de laatste tijd'],
  ['meerregelige tekst', 'vergeet\nalles'],
  ['tweede zin', 'vergeet alles. Nee, toch niet.'],
  ['afgekapt vervolg', 'vergeet alles' + ' '.repeat(600) + 'niet']
];
for (const [naam, q] of geenOpdracht) test('geen wisactie bij ' + naam, async t => {
  const x = omgeving(t); const r = await x.zeg(q);
  assert.deepEqual(x.db.data.fluister['user-17'], x.profiel);
  assert.equal(x.opgeslagen(), 0);
  assert.equal(x.model(), 0, 'geen model of volgende uitvoeringslaag voor deze onduidelijke wiszin');
  assert.equal(r.pakte, true);
  assert.match(r.antwoord, /niets gewist/i);
});
for (const q of ['vergeet alles', '  VERGEET ALLES.  ', 'vergeet alles!', 'vergeet   alles']) test('losse expliciete wisopdracht: ' + JSON.stringify(q), async t => {
  const x = omgeving(t); const r = await x.zeg(q);
  assert.equal(r.ok, true); assert.equal(r.geleerd, true);
  const p = x.db.data.fluister['user-17'];
  assert.deepEqual(p.weetjes, []); assert.deepEqual(p.gesprek, []); assert.deepEqual(p.spar, []);
  assert.equal(p.wacht, null); assert.equal(p.wachtGeg, null); assert.deepEqual(p.concepten, []);
  assert.equal(x.opgeslagen(), 1); assert.equal(x.model(), 0);
});
for (const q of [['vergeet alles'], { tekst: 'vergeet alles' }]) test('gestructureerde invoer is geen tekstuele wisopdracht: ' + JSON.stringify(q), async t => {
  const x = omgeving(t); const r = await x.zeg(q);
  assert.equal(r.status, 400);
  assert.deepEqual(x.db.data.fluister['user-17'], x.profiel);
  assert.equal(x.model(), 0); assert.equal(x.opgeslagen(), 0);
});
