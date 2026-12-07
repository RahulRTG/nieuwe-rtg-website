/* Afgebakende overhoorlijsten: dezelfde berekening met AI aan/uit,
   geen deelherkenning, geen modeluitwijk, geen opslag bij geweigerde invoer. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/leren/overhoren/lijsten');

for (const stand of ['0', '1']) test('vaste leerroute met RTG_AI_UIT=' + stand, async () => {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = stand;
  let nummer = 0, opgeslagen = 0, modellen = 0;
  const data = { lijsten: {} };
  const kern = maak({ L: () => data, rid: () => 'lijst-' + ++nummer,
    nu: () => '2026-12-08T00:00:00Z', schoon: (x, n) => String(x || '').trim().slice(0, n),
    sociaalRate: () => true, save: () => opgeslagen++,
    anthropic: { messages: { create: async () => { modellen++; throw Error('Model mag niet worden gebruikt'); } } } });
  try {
    for (let tafel = 1; tafel <= 20; tafel++) {
      const r = await kern.lijstAi('eigenaar', 'tafel van ' + tafel, 'kind', true);
      assert.equal(r.status, 200); assert.equal(r.ai, false); assert.equal(r.handmatig, false);
      assert.equal(r.bron, 'tafelregel-v1'); assert.equal(r.aantal, 10);
      const lijst = kern.lijstHaal('eigenaar', r.id).lijst;
      assert.equal(lijst.naam, 'De tafel van ' + tafel);
      assert.deepEqual(lijst.paren, Array.from({ length: 10 }, (_, i) => ({ v: (i + 1) + ' x ' + tafel, a: String((i + 1) * tafel) })));
      assert.equal(kern.lijstHaal('ander', r.id).status, 404);
      assert.equal(kern.lijstWeg('ander', r.id).status, 404);
    }
    for (const naam of ['Hoofdsteden van Europa', 'Engelse woordjes', 'Franse woordjes', 'Provincies en hoofdsteden', 'De tafels van 6 tot en met 9']) {
      const r = await kern.lijstAi('eigenaar', naam, 'kind');
      assert.equal(r.ai, false, 'ook zonder vast-vlag gaat de bekende lijst voor het model');
      assert.equal(r.handmatig, false); assert.equal(r.bron, 'gecontroleerde-vaste-lijst');
      assert.equal(kern.lijstHaal('eigenaar', r.id).lijst.naam, naam);
    }
    const voor = JSON.stringify(data), aantal = opgeslagen;
    for (const vraag of ['tafel van 0', 'tafel van 21', 'tafel van 2.5', 'tafel van 02',
      'tafel van 2 behalve 4', 'geen Engels', 'Frans hoofdstuk 3', 'hoofdsteden van Azië',
      'rekenen met breuken', 'Engels en Frans', '<b>Engels</b>', 'tafel\nvan 2',
      'Engels' + ' '.repeat(80), {}, null]) {
      const r = await kern.lijstAi('eigenaar', vraag, 'kind', true);
      assert.equal(r.status, 422, JSON.stringify(vraag));
      assert.equal(r.id, undefined);
    }
    assert.equal(JSON.stringify(data), voor); assert.equal(opgeslagen, aantal);
    assert.equal(modellen, 0, 'geen enkele modelaanroep in beide standen');
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

test('lijstlimiet blijft gelden voor automatisch berekende tafels', async () => {
  let opgeslagen = 0;
  const data = { lijsten: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i, { van: 'lid' }])) };
  const kern = maak({ L: () => data, sociaalRate: () => true, schoon: String, save: () => opgeslagen++ });
  const r = await kern.lijstAi('lid', 'tafel van 2', 'kind', true);
  assert.equal(r.status, 400); assert.equal(opgeslagen, 0);
});

for (const stand of ['0', '1']) test('expliciet projectplan met RTG_AI_UIT=' + stand, async () => {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = stand;
  let nummer = 0, opgeslagen = 0, seinen = 0, modellen = 0;
  const p = { id: 'p', titel: 'Een vrije titel zonder sleutelwoord', wat: '', leden: ['lid', 'ander'], taken: [] };
  const kern = require('../server/kern/leren/projecten')({ L: () => ({ projecten: { p } }),
    sociaalRate: () => true, norm: s => s.toLowerCase(), rid: () => String(++nummer),
    save: () => opgeslagen++, seintje: () => seinen++,
    anthropic: { messages: { create: async () => { modellen++; throw Error('Geen model'); } } } });
  try {
    for (const sjabloon of ['presentatie', 'verslag', 'bouwen']) {
      const r = await kern.projectAi('lid', { id: 'p', sjabloon });
      assert.equal(r.status, 200); assert.equal(r.erbij, 6);
      assert.equal(r.handmatig, false); assert.equal(r.ai, false);
      assert.equal(r.bron, 'gecontroleerd-projectsjabloon');
      const s = opgeslagen, n = seinen;
      assert.equal((await kern.projectAi('lid', { id: 'p', sjabloon })).erbij, 0);
      assert.equal(opgeslagen, s); assert.equal(seinen, n, 'herhalen geeft geen dubbele melding');
    }
    const voor = JSON.stringify(p);
    assert.equal((await kern.projectAi('vreemde', { id: 'p', sjabloon: 'presentatie' })).status, 404);
    for (const sjabloon of ['onbekend', null, {}, 'constructor', ''])
      assert.equal((await kern.projectAi('lid', { id: 'p', sjabloon })).status, 422);
    assert.equal(JSON.stringify(p), voor);
    p.taken = Array.from({ length: 39 }, (_, i) => ({ tekst: 'Eigen taak ' + i }));
    const vol = JSON.stringify(p), s = opgeslagen, n = seinen;
    assert.equal((await kern.projectAi('lid', { id: 'p', sjabloon: 'bouwen' })).status, 422);
    assert.equal(JSON.stringify(p), vol, 'geen half sjabloon');
    assert.equal(opgeslagen, s); assert.equal(seinen, n); assert.equal(modellen, 0);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
