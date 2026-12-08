#!/usr/bin/env node
/* Diagnose naast de bestaande APPWERKT-meter, geen tweede voltooiingsregister.
   De hele statische appoppervlakte wordt geteld, ook buiten de 114 ingangen.
   Een lexicale modeltreffer of een ontbrekende treffer bewijst geen gedrag.
   --browser draait de bestaande bereik/bediening-proef in de strikte stand.
   De zes andere bewijzen worden NIET uit oude runs geleend.
   Uitvoer uitsluitend in .release; APPWERKT.json wordt niet overschreven. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { zonderCommentaar } = require('./lib/bron');
const WORTEL = path.join(__dirname, '..');
const HAS = s => crypto.createHash('sha256').update(s).digest('hex');
function bestanden(map) {
  return fs.readdirSync(map, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(d => {
    if (['node_modules', '.git', 'data'].includes(d.name) || d.isSymbolicLink()) return [];
    const p = path.join(map, d.name);
    return d.isDirectory() ? bestanden(p) : /\.(js|html|json)$/.test(d.name) ? [p] : [];
  });
}
function inventaris(wortel = WORTEL, apps, eigenaren) {
  apps ||= require(path.join(wortel, 'server/kern/appcatalogus-data')).APPS;
  eigenaren ||= JSON.parse(fs.readFileSync(path.join(wortel, 'SCHERMEIGENAAR.json'), 'utf8')).schermen;
  const hashes = { appcatalogus: HAS(JSON.stringify(apps)), schermeigenaren: HAS(JSON.stringify(eigenaren)) };
  const kandidaten = [], schermen = [];
  for (const map of ['server', 'public']) for (const p of bestanden(path.join(wortel, map))) {
    const rel = path.relative(wortel, p).split(path.sep).join('/');
    const tekst = fs.readFileSync(p, 'utf8'); hashes[rel] = HAS(tekst);
    if (rel.startsWith('public/apps/') && rel.endsWith('.html')) {
      const eigenaar = eigenaren[rel.slice(7)] || null;
      schermen.push({ bestand: rel, capability: eigenaar?.capability || null,
        doelgroep: eigenaar?.doelgroep || null, eigenaarrol: eigenaar?.rol || null, doel: eigenaar?.doel || null,
        gelijkwaardigheid: 'NIET_BEWEZEN' });
    }
    if (!/\.(js|html)$/.test(rel)) continue;
    const kaal = zonderCommentaar(tekst, { soort: rel.endsWith('.html') ? 'html' : 'js' });
    const signalen = [
      ['modelaanroep', /messages\s*\.\s*create\s*\(|chat\s*\.\s*completions|generateContent\s*\(|responses\s*\.\s*create\s*\(/],
      ['browser-spraak', /SpeechRecognition|webkitSpeechRecognition|speechSynthesis/],
      ['toestelmodel', /onnxruntime|InferenceSession|RTGToestel/],
      ['handmatige-uitweg', /werkkaart\s*\(|handmatig_nodig/]
    ].filter(([, patroon]) => patroon.test(kaal)).map(([naam]) => naam);
    if (signalen.length) kandidaten.push({ bestand: rel, signalen, oordeel: 'TE_ONDERZOEKEN' });
  }
  return { bronhash: HAS(JSON.stringify(hashes)), bestanden: Object.keys(hashes).length - 2,
    apps: apps.map(a => ({ id: a.id, naam: a.naam, ingang: a.url })), schermen, kandidaten,
    grenzen: ['Lexicale kandidaatscan: indirecte aanroepen kunnen ontbreken en strings kunnen extra treffers geven.',
      'Geen treffer betekent niet modelvrij bewezen. Dynamisch gepubliceerde apps zijn niet volledig geïnventariseerd.',
      'Een scherm of bibliotheekapp is geen volledige lijst taken, rollen, talen en toegankelijkheidsvarianten.'] };
}
function browserOordeel(meting) {
  // APPWERKT stelt menselijk na de browserronde samen met oude taakproeven.
  // Ook dat samengestelde bewijs mag niet als een nieuwe strikte proef gelden.
  const gemeten = new Set(['bereikbaar', 'bedienbaar']);
  const bewijzen = require('./lib/appcontract').BEWIJZEN;
  return meting.regels.map(r => ({ functie: r.functie, app: r.app, ingang: r.ingang, persona: r.persona,
    gelijkwaardigheid: 'NIET_BEWEZEN',
    bewijzen: Object.fromEntries(bewijzen.map(k => [k, gemeten.has(k) ? r.bewijzen[k] || { status: 'NIET_GETEST' } :
      { status: 'NIET_GETEST', reden: 'Geen modelvrije taakproef in deze browsermeting; oude bewijzen niet overgenomen.' }])),
    risicoFixtures: r.risicoFixtures || [], nietKlikbaar: r.nietKlikbaar || [], waarnemingen: r.waarnemingen || [] }));
}
async function main() {
  const scan = inventaris();
  const uit = { soort: 'modelvrije-breedtediagnose', op: new Date().toISOString(),
    inventaris: scan, gelijkwaardigheid: 'NIET_BEWEZEN', browser: null };
  if (process.argv.includes('--browser')) {
    const { aiVrijeOmgeving, MODEL_OMGEVING } = require('./ai-vrij-werkt');
    const env = aiVrijeOmgeving(process.env);
    for (const k of MODEL_OMGEVING) delete process.env[k];
    Object.assign(process.env, env);
    // Ook dit proces sluit uitgaand netwerk; kindservers erven de preload.
    require('../test/ai-vrij-netwerk-slot');
    const meting = await require('./appwerkt').meet();
    uit.browser = { stand: 'RTG_AI_UIT=1', regels: browserOordeel(meting),
      sessiesOvergeslagen: meting.sessiesOvergeslagen,
      bronOngewijzigd: scan.bronhash === inventaris().bronhash,
      beperking: 'Alleen bereik en bediening; muterende klikken kunnen testantwoorden krijgen. Menselijk en taakafronding zijn niet afzonderlijk bewezen.' };
  }
  const doel = path.join(WORTEL, '.release', 'modelvrij-breedte.json');
  fs.mkdirSync(path.dirname(doel), { recursive: true });
  fs.writeFileSync(doel, JSON.stringify(uit, null, 2) + '\n');
  console.log(JSON.stringify({ apps: scan.apps.length, schermen: scan.schermen.length,
    kandidaatBestanden: scan.kandidaten.length, browserIngangen: uit.browser?.regels.length || 0,
    gelijkwaardigheid: uit.gelijkwaardigheid, rapport: doel }, null, 2));
}
module.exports = { inventaris, browserOordeel };
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
