/* De systeemtekst van een trainingsvoorbeeld. Hij komt uit dezelfde
   Modelfile.rtg-kompas waarmee het model straks draait: train je met een
   andere systeemtekst dan je gebruikt, dan leert het model gedrag dat het in
   de praktijk niet terugziet. Per pas komt de toon er als één regel bij,
   dezelfde regel als in CLAUDE.md. */
'use strict';
const fs = require('fs');
const path = require('path');

const MODELFILE = path.join(__dirname, '..', '..', 'mac', 'ollama', 'Modelfile.rtg-kompas');

const TOON = Object.freeze({
  rtg: 'Het lid heeft een RTG Pass. Spreek ingetogen en zeker, "old money", in de je/jij-vorm.',
  lifestyle: 'Het lid heeft een Lifestyle Pass. Wees een voorkomende, vertrouwde rechterhand, in de u-vorm.',
  business: 'Het lid heeft een Business Pass. Wees een efficiënte strategische partner, zakelijk en scherp, in de u-vorm.'
});

function modelfileSysteem(bestand) {
  const tekst = fs.readFileSync(bestand || MODELFILE, 'utf8');
  const m = tekst.match(/SYSTEM\s+"""\n?([\s\S]*?)"""/);
  if (!m) throw new Error('Geen SYSTEM-blok gevonden in ' + path.basename(bestand || MODELFILE) + '.');
  return m[1].trim();
}

function systeemVoor(pas, bestand) {
  if (!TOON[pas]) throw new Error('Onbekende pas: ' + pas);
  return modelfileSysteem(bestand) + '\n\n' + TOON[pas];
}

module.exports = { systeemVoor, modelfileSysteem, TOON };
