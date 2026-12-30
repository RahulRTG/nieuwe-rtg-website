#!/usr/bin/env node
'use strict';

/* EEN DEEL VAN DE EXPERIENCE-A11Y-SCAN, OP EEN EIGEN MACHINE.

   Meet een derde van de schermen met dezelfde adapter, dezelfde procesopruiming
   en dezelfde tijdsgrens als de hele ronde, en verpakt de ruwe meting met de
   kandidaat waar zij bij hoort. Alleen als de bron voor en na de meting dezelfde
   schone commit was. Dit deel velt geen oordeel; dat doet de proef over alle
   delen samen.

   Gebruik: node scripts/experience-a11y-deel.js --deel=1/3 --uit=<bestand> */
const fs = require('node:fs');
const path = require('node:path');
const { scan, DELEN } = require('./experience-a11y-scan');
const { schrijf } = require('./lib/experience/a11y-delen');

const ROOT = path.join(__dirname, '..');

function bronVan(root = ROOT) {
  const kandidaat = require('./lib/experience/evidence').candidate(root);
  if (!kandidaat.ok) throw new Error(kandidaat.reason);
  const lees = naam => JSON.parse(fs.readFileSync(path.join(root, 'experience-architecture', naam), 'utf8'));
  return { commit: kandidaat.commit, sourceHash: require('./lib/experience/coverage')
    .sourceHash(root, lees('coverage-contract.json'), lees('signatures.json')) };
}

async function meetDeel({ deel, uit, root = ROOT, bron = () => bronVan(root), timeoutMs }) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(deel || '');
  if (!m || Number(m[2]) !== DELEN || Number(m[1]) > DELEN) throw new Error('--deel verwacht N/' + DELEN + '.');
  if (!uit) throw new Error('--uit=<bestand> is verplicht.');
  const nummer = Number(m[1]), los = path.resolve(uit) + '.los';
  fs.mkdirSync(path.dirname(los), { recursive: true });
  fs.rmSync(uit, { force: true });
  const voor = bron();
  try {
    const resultaat = await scan({ metingUit: los, root, alleen: nummer, ...(timeoutMs ? { timeoutMs } : {}) });
    if (resultaat.status) return resultaat;
    const na = bron();
    if (na.commit !== voor.commit || na.sourceHash !== voor.sourceHash) throw new Error('De bron veranderde tijdens de meting.');
    schrijf(uit, { nummer, delen: DELEN, ...voor, meting: JSON.parse(fs.readFileSync(los, 'utf8')) });
    return resultaat;
  } finally { fs.rmSync(los, { force: true }); }
}

if (require.main === module) {
  const vlag = naam => (process.argv.find(arg => arg.startsWith('--' + naam + '=')) || '').slice(naam.length + 3);
  meetDeel({ deel: vlag('deel'), uit: vlag('uit') }).then(resultaat => {
    if (resultaat.log) console.log(resultaat.log);
    process.exitCode = resultaat.status;
  }).catch(fout => {
    console.error('[experience-a11y] fout:', fout.message);
    process.exitCode = 1;
  });
}

module.exports = { meetDeel, bronVan };
