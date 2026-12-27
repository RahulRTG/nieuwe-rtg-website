/* Het archief en de losse kopieen teruglezen.

   In server/data/archief staan de tickets en boekingen die uit het werkgeheugen
   zijn gehaald (server/archief.js, server/db/tx/staart.js). Met RTG_ENC_KEY is
   elke regel verzegeld, en dan is `cat` niet genoeg meer. Dit scriptje maakt ze
   weer leesbaar, met dezelfde sleutel als de server. De kopie die een upgrade
   vooraf maakt (backups/pre-upgrade-*.json) gaat op dezelfde manier open.

   Gebruik:
     npm run archief                               wat er ligt, met aantallen
     npm run archief -- orders-2026-03.jsonl       een bestand uit het archief
     npm run archief --silent -- <pad> > uit.jsonl een bestand van elders

   Per record een regel JSON op stdout; meldingen gaan naar stderr. Gaat er iets
   niet open, dan staat dat er en is de uitgang 1. */
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.RTG_DATA_DIR || path.join(__dirname, '..', 'server', 'data');
const MAP = path.join(DATA_DIR, 'archief');
const { lees } = require('../server/archiefregels');

let mislukt = 0;
const meld = zin => { mislukt++; console.error('  ' + zin); };

const arg = process.argv[2];
if (arg) {
  const bestand = fs.existsSync(arg) ? arg : path.join(MAP, path.basename(arg));
  let aantal = 0;
  for (const record of lees(bestand, meld)) { aantal++; console.log(JSON.stringify(record)); }
  // Een bestand met maar een regel zonder regeleinde telt bij het lezen als afgebroken.
  if (!aantal && !mislukt) meld(path.basename(bestand) + ': er ging geen enkel record open.');
} else {
  let namen = [];
  try { namen = fs.readdirSync(MAP).filter(n => n.endsWith('.jsonl')).sort(); } catch (e) { /* nog niets gearchiveerd */ }
  if (!namen.length) console.log('Geen archief in ' + MAP + '.');
  for (const naam of namen) {
    let aantal = 0;
    for (const record of lees(path.join(MAP, naam), meld)) if (record) aantal++;
    console.log(naam.padEnd(34) + String(aantal).padStart(8) + ' record(s)');
  }
}
if (mislukt) {
  console.error('Niet alles ging open. Draait dit script met dezelfde RTG_ENC_KEY als de server?');
  process.exitCode = 1;
}
