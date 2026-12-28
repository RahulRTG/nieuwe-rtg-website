#!/usr/bin/env node
/* De officiele onderwijseisen overnemen uit de publicatie van SLO, of nakijken
   of wat hier staat nog letterlijk hetzelfde is.

     node scripts/officieel-bron.js <map met curriculum-kerndoelen>            schrijft
     node scripts/officieel-bron.js <map met curriculum-kerndoelen> --controle zakt bij verschil

   De map is een kloon van https://github.com/slonl/curriculum-kerndoelen. Er
   wordt niets herschreven, ingekort of aangevuld: wat de bron niet zegt, zoals
   de wettelijke status of een ingangsdatum, komt hier ook niet in te staan. */
'use strict';
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');

const DOEL = path.join(__dirname, '..', 'server', 'kern', 'leerstof-data', 'officieel-nl-po-rekenen.json');
const VAK = 'Rekenen en wiskunde', REEKS = /^PO Kerndoel \d+$/;

function lees(map) {
  const git = (...a) => execFileSync('git', ['-C', map].concat(a), { encoding: 'utf8' }).trim();
  const data = (n) => JSON.parse(fs.readFileSync(path.join(map, 'data', n), 'utf8'));
  const doelen = new Map(data('kerndoelen.json').map(x => [x.id, x]));
  const domeinen = new Map(data('domeinen.json').map(x => [x.id, x]));
  const vak = data('vakleergebieden.json').find(x => x.title === VAK);
  const eisen = [];
  for (const d of vak.kerndoel_domein_id.map(id => domeinen.get(id))) for (const id of d.kerndoel_id) {
    const x = doelen.get(id);
    if (x && REEKS.test(x.prefix)) eisen.push({ id: x.id, code: x.prefix, kort: x.description, tekst: x.title, domein: d.title });
  }
  eisen.sort((a, b) => a.code.localeCompare(b.code));
  return { id: 'nl-po-rekenen@' + git('log', '-1', '--format=%s').replace(/^Release /, 'slo-'), land: 'NL', trap: 'po', vak: 'rekenen',
    naam: 'Kerndoelen basisonderwijs, ' + VAK, uitgever: 'SLO', bron: 'https://github.com/slonl/curriculum-kerndoelen',
    vastlegging: git('rev-parse', 'HEAD'), gepubliceerd: git('log', '-1', '--format=%cI').slice(0, 10), eisen };
}

if (require.main === module) {
  const map = process.argv[2];
  if (!map) { console.error('Geef de map met de SLO-publicatie op.'); process.exit(2); }
  const nieuw = JSON.stringify(lees(path.resolve(map)), null, 1) + '\n';
  if (process.argv.includes('--controle')) {
    if (fs.readFileSync(DOEL, 'utf8') !== nieuw) { console.error('De vastgelegde eisen wijken af van deze publicatie.'); process.exit(1); }
    console.log('Letterlijk gelijk aan de publicatie.');
  } else { fs.writeFileSync(DOEL, nieuw); console.log('Geschreven: ' + path.basename(DOEL)); }
}
module.exports = { lees };
