'use strict';

/* Een serververbod op nieuwe downloads is niet genoeg: een eerder opgehaald
   model kan nog in OPFS liggen of door een aanroeper zijn meegegeven. Deze
   toets voert de drie browseringangen met zulke lokbytes uit en bewijst dat
   ze vóór manifestcontrole, parsing of celopening weigeren. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wortel = path.join(__dirname, '..');
const lees = bestand => fs.readFileSync(path.join(wortel, bestand), 'utf8');
const AI_VRIJ = Object.freeze({ aiVrij: true, browserToestelModellen: false });
const NORMAAL = Object.freeze({ aiVrij: false, browserToestelModellen: true });

function laad(bestand, beleid) {
  const root = beleid ? { RTGAIBeleid: beleid } : {};
  vm.runInNewContext(lees(bestand), root, { filename: bestand });
  return root;
}

function lokBytes() {
  const invoer = {};
  Object.defineProperty(invoer, 'artefacten', {
    get() { throw new Error('artefactbytes zijn gelezen terwijl modelinference dicht moet blijven'); }
  });
  return invoer;
}

test('de rekenaar opent met een gecachet model geen cel in de harde AI-vrije stand', async () => {
  const root = laad('public/shared/toestel/rekenaar.js', AI_VRIJ);
  const invoer = lokBytes();
  invoer.contract = { taak: 'tekst.vector', technieken: ['model'] };
  invoer.kandidaat = { plaats: 'toestel', techniek: 'model', uitvoerder: 'onnx' };
  const uit = await root.RTGToestelRekenaar.voer(invoer);
  assert.deepEqual(uit.stap, 'beleid');
  assert.match(uit.reden, /modelroute staat uit/i);
});

test('spraak en vector lezen geen meegegeven modelbytes in de harde AI-vrije stand', async () => {
  const spraak = laad('public/shared/toestel/spraakvoer.js', AI_VRIJ);
  const vector = laad('public/shared/toestel/vectorvoer.js', AI_VRIJ);
  const spraakUit = await spraak.RTGToestelSpraakVoer.naarTekst(lokBytes());
  const vectorUit = await vector.RTGToestelVectorVoer.naarVectoren(lokBytes());
  for (const uit of [spraakUit, vectorUit]) {
    assert.equal(uit.ok, false);
    assert.equal(uit.stap, 'beleid');
    assert.match(uit.reden, /staat uit/i);
  }
});

test('ook zonder afgeleide browserpolicy bereikt een modelroute geen cel', async () => {
  const root = laad('public/shared/toestel/rekenaar.js');
  const invoer = lokBytes();
  invoer.contract = { taak: 'onbekend', technieken: ['model'] };
  invoer.kandidaat = { plaats: 'toestel', techniek: 'model', uitvoerder: 'nieuw-model' };
  const uit = await root.RTGToestelRekenaar.voer(invoer);
  assert.equal(uit.stap, 'beleid');
});

test('een expliciete niet-model-WASM-route blijft buiten de modelgrens bestaan', async () => {
  const root = laad('public/shared/toestel/rekenaar.js', AI_VRIJ);
  const uit = await root.RTGToestelRekenaar.voer({
    contract: { taak: 'proef.vermenigvuldig', technieken: ['algoritme'] },
    kandidaat: { plaats: 'toestel', techniek: 'algoritme', uitvoerder: 'wasm-proef' },
    artefacten: { module: {} }
  });
  assert.equal(uit.stap, 'grendel', 'de normale manifestgrendel beslist hierna; geen modelpolicy-weigering');

  const actief = laad('public/shared/toestel/rekenaar.js', NORMAAL);
  const modelUit = await actief.RTGToestelRekenaar.voer({
    contract: { taak: 'tekst.vector', technieken: ['model'] },
    kandidaat: { plaats: 'toestel', techniek: 'model', uitvoerder: 'onnx' },
    artefacten: { model: {} }
  });
  assert.equal(modelUit.stap, 'grendel', 'buiten de harde stand blijft de bestaande route bereikbaar');
});
