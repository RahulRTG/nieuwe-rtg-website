#!/usr/bin/env node
'use strict';

// Deze kopie komt uit de workflowrevisie. De bronvergelijking laadt geen code
// uit de kandidaat. Dit is een compatibiliteitscontrole binnen dezelfde job;
// een onafhankelijke beveiligingsgrens vereist een aparte uitvoeromgeving.
const fs = require('node:fs');
const path = require('node:path');
const P = require('./lib/pr-voorbereiding');
const R = require('./lib/voorbereidingsrapport');
const bronstappen = P.STAPPEN.filter(s => s.fase === 'bron');
const protocolbestanden = ['scripts/voorbereidingsbewijs.js', 'scripts/lib/pr-voorbereiding.js',
  'scripts/lib/voorbereidingsslot.js', 'scripts/lib/voorbereidingsrapport.js', 'server/lib/canonieke-json.js'];

function protocol(root) {
  for (const bestand of protocolbestanden) {
    const verwacht = fs.readFileSync(path.join(__dirname, '..', bestand));
    const kandidaat = fs.readFileSync(path.join(root, bestand));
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

function producentbewijs(root, overdracht = false, env = process.env) {
  const map = path.join(root, '.release/pr-voorbereiding');
  const rapport = JSON.parse(fs.readFileSync(path.join(map, 'rapport.json')));
  const nu = P.kandidaat(root);
  // Een andere runner heeft een eigen omgeving. Alleen de benoemde overdracht
  // vergelijkt de bron; gewone rapportvalidatie blijft exact op omgeving binden.
  const bron = overdracht ? rapport.kandidaat : nu;
  R.controleerProducent(rapport, bron, P.PRODUCENT_STAPPEN, map, fs.readFileSync(path.join(root, 'NORM.json')));
  if (R.hash(rapport.herkomst) !== R.hash(R.herkomst(env)) ||
      rapport.kandidaat.commit !== nu.commit || rapport.kandidaat.boom !== nu.boom ||
      rapport.kandidaat.meetdag !== nu.meetdag ||
      (overdracht && (env.GITHUB_JOB !== 'performance-debt' || env.RTG_PREPARATION_HASH !== rapport.rapportHash)) ||
      (!overdracht && env.GITHUB_JOB !== 'bron'))
    throw new Error('Producentoverdracht hoort niet bij deze bron, workflowrun of bewijsjob.');
  return rapport;
}

if (require.main === module) {
  try {
    const [mode, root, doel = 'voorbereiding'] = process.argv.slice(2);
    if (!['--protocol', '--controle'].includes(mode) || !root) throw new Error('Gebruik --protocol of --controle met een kandidaatmap.');
    if (!['voorbereiding', 'prestatiebewijs'].includes(doel)) throw new Error('Onbekend bewijsdoel.');
    const rapport = mode === '--protocol' ? protocol(path.resolve(root)) :
      doel === 'prestatiebewijs' ? producentbewijs(path.resolve(root)) : bewijs(path.resolve(root));
    if (mode === '--controle' && process.env.GITHUB_OUTPUT)
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'rapport_hash=' + rapport.rapportHash + '\n');
    console.log('Bronvoorbereiding: ' + mode.slice(2) + ' gecontroleerd vanuit de workflowrevisie.');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { protocol, bewijs, producentbewijs, protocolbestanden };
