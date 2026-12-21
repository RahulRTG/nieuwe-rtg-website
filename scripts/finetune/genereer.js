#!/usr/bin/env node
/* CONCEPTVOORBEELDEN MAKEN: per zaad (finetune/zaden.json) een conceptantwoord.

   Het antwoord komt van het model dat RTG nu al gebruikt (de keten van
   server/ai.js, dus lokaal eerst). Dat is een EERSTE OPZET en geen
   trainingsdata: alles krijgt status `concept`, en pas een mens maakt er met
   `npm run finetune:keur` een goedgekeurd voorbeeld van. De zaden zijn
   verzonnen ledenvragen; er gaat geen ledendata het model in.

   Zonder model weigert dit script. Een vast of verzonnen antwoord als
   "voorbeeld" opslaan zou het model precies leren wat we niet willen.

   Draai:  npm run finetune:genereer
           npm run finetune:genereer -- --zaad=rtg-07   alleen dat zaad
           npm run finetune:genereer -- --opnieuw       ook zaden die al een concept hebben */
'use strict';
const fs = require('fs');
const path = require('path');
const { maakAI } = require('../../server/ai');
const { systeemVoor } = require('../lib/fijnafstemming/systeem');
const { keurVoorbeeld } = require('../lib/fijnafstemming/poort');
const voorraad = require('../lib/fijnafstemming/voorraad');

const ZADEN = path.join(__dirname, '..', '..', 'finetune', 'zaden.json');

/* Wat het model bij het opstellen extra meekrijgt. Dit staat NIET in de
   trainingsdata (daar staat alleen de systeemtekst van het Modelfile): het
   helpt alleen het concept dichter bij een goedkeurbaar antwoord te krijgen. */
const OPSTELREGELS = 'Je schrijft een voorbeeldantwoord voor de training van het RTG-model. ' +
  'Beloof nooit toegang tot een pas en zeg nooit dat iets geboekt, betaald of bevestigd is: ' +
  'je maakt een voorstel of een aanvraag, en een mens rondt af. Noem geen echte hotel- of ' +
  'luchtvaartmerken. Houd het kort: hooguit vijf zinnen, tenzij de vraag meer vraagt.';

function tekstVan(antwoord) {
  return (antwoord && antwoord.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
}

async function genereer({ ai, zaden, bestaand, alleen, opnieuw, model }) {
  const heeft = new Set(bestaand.filter(v => v.bron && v.bron.zaad).map(v => v.bron.zaad));
  const nieuw = [];
  for (const z of zaden) {
    if (alleen && z.id !== alleen) continue;
    if (!opnieuw && heeft.has(z.id)) continue;
    /* Een zaad over iets wat RTG NIET heeft (bestaat: "nee") krijgt die kennis als
       hint mee: het model moet leren dat eerlijk te zeggen, en kan dat niet weten. */
    const hint = z.bestaat === 'nee' ? '\n\nLet op: wat het lid hier vraagt, biedt RTG niet aan. Zeg dat eerlijk en verzin niets.'
      : z.bestaat === 'deels' ? '\n\nLet op: RTG biedt dit maar gedeeltelijk aan. Beloof niet meer dan er is.' : '';
    const r = await ai.messages.create({ model: model || 'claude-sonnet-5', max_tokens: 500,
      system: systeemVoor(z.pas) + '\n\n' + OPSTELREGELS + hint, messages: [{ role: 'user', content: z.vraag }] });
    const vb = { id: z.id + '-' + Date.now().toString(36), pas: z.pas, domein: z.domein || undefined, thema: z.thema,
      messages: [{ role: 'user', content: z.vraag }, { role: 'assistant', content: tekstVan(r) }],
      bron: { soort: 'gegenereerd', zaad: z.id, aanbieder: ai.actief || null, model: (r && r.model) || null },
      status: 'concept' };
    vb.poort = keurVoorbeeld(vb);
    nieuw.push(vb);
  }
  return nieuw;
}

async function main() {
  const arg = (n) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
  const ai = maakAI();
  if (!ai) {
    console.error('Geen model ingesteld (LOCAL_AI_URL of een externe sleutel). Concepten zonder model maken we niet.');
    process.exit(2);
  }
  const zaden = JSON.parse(fs.readFileSync(ZADEN, 'utf8')).zaden;
  const bestaand = voorraad.lees();
  const nieuw = await genereer({ ai, zaden, bestaand, alleen: arg('zaad'), opnieuw: process.argv.includes('--opnieuw') });
  voorraad.schrijf(bestaand.concat(nieuw));
  const metBevinding = nieuw.filter(v => v.poort.length).length;
  console.log(nieuw.length + ' concept(en) toegevoegd via ' + (ai.actief || '?') + '; ' + metBevinding +
    ' met een bevinding van de poort. Keur ze met: npm run finetune:keur -- --door=<naam>');
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { genereer, OPSTELREGELS };
