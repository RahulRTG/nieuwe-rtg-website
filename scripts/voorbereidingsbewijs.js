#!/usr/bin/env node
'use strict';

// Deze kopie komt uit de workflowrevisie. De bronvergelijking laadt geen code
// uit de kandidaat. Dit is een compatibiliteitscontrole binnen dezelfde job;
// een onafhankelijke beveiligingsgrens vereist een aparte uitvoeromgeving.
const fs = require('node:fs');
const path = require('node:path');
const P = require('./lib/pr-voorbereiding');
const bronstappen = P.STAPPEN.filter(s => s.fase === 'bron');
const protocolbestanden = ['voorbereidingsbewijs.js', 'lib/pr-voorbereiding.js',
  'lib/voorbereidingsslot.js', 'lib/voorbereidingsrapport.js'];

function protocol(root) {
  for (const bestand of protocolbestanden) {
    const verwacht = fs.readFileSync(path.join(__dirname, bestand));
    const kandidaat = fs.readFileSync(path.join(root, 'scripts', bestand));
    if (!verwacht.equals(kandidaat))
      throw new Error('Kandidaat ondersteunt niet het verplichte bronprotocol van deze workflowrevisie: ' + bestand);
  }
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
module.exports = { protocol, bewijs, protocolbestanden };
