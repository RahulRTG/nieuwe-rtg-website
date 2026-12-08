'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/experience/broker-uitvoeringslot');
const opdracht = { previewId: 'p', idempotencyKey: 'sleutel-een' };
test('andere actors en onafhankelijke opdrachten wachten niet op een lopende uitvoering', async () => {
  const slot = maak({ actor: k => k }); let vrij;
  const wacht = new Promise(resolve => { vrij = resolve; });
  const eerste = slot('a', opdracht, () => wacht);
  try {
    assert.equal(await slot('b', opdracht, () => 'ander lid'), 'ander lid');
    assert.equal(await slot('a', { previewId: 'q', idempotencyKey: 'sleutel-twee' }, () => 'ander werk'), 'ander werk');
  } finally { vrij(); await eerste; }
});
test('drie identieke verzoeken wachten tot de vorige commit afloopt', async () => {
  const slot = maak({ actor: k => k }); let vrij, actief = 0, maximum = 0;
  const wacht = new Promise(resolve => { vrij = resolve; });
  const uitvoeren = async () => { ++actief; maximum = Math.max(maximum, actief); await wacht; --actief; return 'klaar'; };
  const verzoeken = [slot('a', opdracht, uitvoeren), slot('a', opdracht, uitvoeren), slot('a', opdracht, uitvoeren)];
  try {
    await new Promise(resolve => setImmediate(resolve)); assert.equal(actief, 1);
  } finally { vrij(); }
  assert.deepEqual(await Promise.all(verzoeken), ['klaar', 'klaar', 'klaar']);
  assert.equal(maximum, 1);
});
test('een commitfout geeft het slot vrij zonder een succesresultaat te cachen', async () => {
  const slot = maak({ actor: k => k }); let vrij, aanroepen = 0;
  const wacht = new Promise(resolve => { vrij = resolve; });
  const fout = slot('a', opdracht, async () => { ++aanroepen; await wacht; throw new Error('commit mislukt'); });
  const verwachteFout = assert.rejects(fout, /commit mislukt/);
  const tweede = slot('a', opdracht, () => { ++aanroepen; return 'opnieuw gecontroleerd'; });
  vrij(); await verwachteFout;
  assert.equal(await tweede, 'opnieuw gecontroleerd'); assert.equal(aanroepen, 2);
});
