#!/usr/bin/env node
'use strict';

// In de gedeelde workflow komt dit bestand, met zijn twee hulpmodulebestanden,
// uit de workflowrevisie. De kandidaat bepaalt nooit zelf de verwachte bronset.
const fs = require('node:fs');
const path = require('node:path');
const P = require('./lib/pr-voorbereiding');
const bronstappen = P.STAPPEN.filter(s => s.fase === 'bron');

function protocol(root, verwacht = bronstappen) {
  const kandidaat = require(path.join(root, 'scripts/lib/pr-voorbereiding.js'));
  const stappen = kandidaat.STAPPEN;
  if (!Array.isArray(stappen) || stappen.some(s => !['bron', 'uitvoering'].includes(s.fase)) ||
      P.hash(stappen.filter(s => s.fase === 'bron')) !== P.hash(verwacht))
    throw new Error('Kandidaat ondersteunt niet de verplichte bronset van deze workflowrevisie.');
}

function bewijs(root, verwacht = bronstappen) {
  const map = path.join(root, '.release/pr-voorbereiding');
  const rapport = JSON.parse(fs.readFileSync(path.join(map, 'rapport.json'), 'utf8'));
  P.controleer(rapport, P.kandidaat(root), verwacht, map);
  return rapport;
}

if (require.main === module) {
  try {
    const [mode, root] = process.argv.slice(2);
    if (!['--protocol', '--controle'].includes(mode) || !root) throw new Error('Gebruik --protocol of --controle met een kandidaatmap.');
    (mode === '--protocol' ? protocol : bewijs)(path.resolve(root));
    console.log('Bronvoorbereiding: ' + mode.slice(2) + ' gecontroleerd vanuit de workflowrevisie.');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { protocol, bewijs };
