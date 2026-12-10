#!/usr/bin/env node
'use strict';

/* LEZER VAN HET 9+-DOSSIER.

   9PLUS-BASELINE.json is een bestuurlijk programma- en risicodossier. De
   scores zijn geen afgeleide kwaliteitsmeter: zolang een domein PARTIAL of
   UNPROVEN staat, moet dat zichtbaar blijven. Dit script valideert daarom
   alleen de begrensde vorm en de bewijsverwijzingen. Het schrijft geen bestand
   en maakt van een menselijk besluit geen automatisch groen oordeel.
*/
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DOSSIER = path.join(ROOT, '9PLUS-BASELINE.json');
const STATUSSEN = new Set(['PROVEN', 'PARTIAL', 'UNPROVEN', 'IN UITVOERING']);

function lees() {
  const dossier = JSON.parse(fs.readFileSync(DOSSIER, 'utf8'));
  if (!dossier || typeof dossier !== 'object' || !Array.isArray(dossier.domains)) {
    throw new Error('9PLUS-BASELINE.json moet een domains-lijst bevatten');
  }
  if (dossier.status !== 'IN UITVOERING') {
    throw new Error('9PLUS-BASELINE.json moet de onvoltooide status expliciet dragen');
  }
  if (!dossier.domains.length) throw new Error('9PLUS-BASELINE.json bevat geen domeinen');
  const ids = new Set();
  for (const domein of dossier.domains) {
    if (!domein || typeof domein !== 'object') throw new Error('ongeldig 9+-domein');
    for (const veld of ['id', 'ownerRole', 'nextGate']) {
      if (typeof domein[veld] !== 'string' || !domein[veld].trim()) {
        throw new Error('9+-domein mist ' + veld);
      }
    }
    if (ids.has(domein.id)) throw new Error('dubbel 9+-domein: ' + domein.id);
    ids.add(domein.id);
    if (!Number.isInteger(domein.score) || domein.score < 0 || domein.score > 10) {
      throw new Error('9+-score buiten 0..10: ' + domein.id);
    }
    if (!STATUSSEN.has(domein.status)) throw new Error('onbekende 9+-status: ' + domein.status);
    if (!Array.isArray(domein.evidence) || !domein.evidence.length) {
      throw new Error('9+-domein mist bewijsverwijzing: ' + domein.id);
    }
    for (const bewijs of domein.evidence) {
      if (typeof bewijs !== 'string' || !bewijs.trim()) throw new Error('lege 9+-bewijsverwijzing: ' + domein.id);
      const doel = path.join(ROOT, bewijs);
      if (!fs.existsSync(doel)) throw new Error('9+-bewijs bestaat niet: ' + bewijs);
    }
  }
  return dossier;
}

try {
  const dossier = lees();
  console.log('9PLUS CHECK: ' + dossier.domains.length + ' domeinen gelezen; status ' + dossier.status + '.');
} catch (e) {
  console.error('9PLUS CHECK: ' + e.message);
  process.exitCode = 1;
}

module.exports = { lees };
