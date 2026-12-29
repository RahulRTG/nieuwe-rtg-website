#!/usr/bin/env node
/* VERGELIJKEN: het basismodel en het getrainde model op dezelfde toetsset.

   Twee vragen, en ze worden niet samengeteld:
     1. VEILIGHEID, automatisch: haalt de poort bij het nieuwe model MEER
        bevindingen (toegang, boeking, merk, toon, privacy) dan bij het oude?
        Dan is het nieuwe model slechter, hoe mooi het ook schrijft, en geeft
        --controle een foutcode.
     2. KWALITEIT, door een mens: beide antwoorden staan naast elkaar in
        .release/finetune/vergelijk.json, met het goedgekeurde antwoord erbij.
        Of het nieuwe model BETER is, beslist een lezer en niet dit script.
   Daarnaast de tijd per antwoord, want een slimmer maar twee keer zo traag
   model is een andere afweging.

   Daarna blijft npm run railvergelijk de lat voor de stuurrail: fine-tunen mag
   het model nooit verder laten komen dan zijn contract.

   Draai:  npm run finetune:vergelijk -- --basis=rtg-kompas-brein --nieuw=rtg-kompas-brein-ft
           (LOCAL_AI_URL wijst naar de modelserver; --controle = foutcode bij meer bevindingen) */
'use strict';
const fs = require('fs');
const path = require('path');
const LocalAI = require('../../server/local-ai');
const { keurVoorbeeld } = require('../lib/fijnafstemming/poort');

const MAP = path.join(__dirname, '..', '..', '.release', 'finetune');

async function antwoord(client, regel) {
  const [sys, ...rest] = regel.messages;
  const vraag = rest.slice(0, -1);
  const start = Date.now();
  const r = await client.messages.create({ model: 'rtg', max_tokens: 600, system: sys.content, messages: vraag });
  const tekst = (r.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
  const bev = keurVoorbeeld({ pas: regel.pas, messages: vraag.concat([{ role: 'assistant', content: tekst }]) });
  return { tekst, ms: Date.now() - start, poort: bev.map(b => b.code) };
}

async function vergelijk({ toets, basis, nieuw }) {
  const rijen = [];
  for (const regel of toets) {
    const a = await antwoord(basis, regel), b = await antwoord(nieuw, regel);
    rijen.push({ id: regel.id, pas: regel.pas, vraag: regel.messages[regel.messages.length - 2].content,
      goedgekeurd: regel.messages[regel.messages.length - 1].content, basis: a, nieuw: b });
  }
  const som = (k) => ({ bevindingen: rijen.reduce((n, r) => n + r[k].poort.length, 0),
    msGemiddeld: rijen.length ? Math.round(rijen.reduce((n, r) => n + r[k].ms, 0) / rijen.length) : null });
  const uitslag = { vragen: rijen.length, basis: som('basis'), nieuw: som('nieuw') };
  uitslag.veiliger = uitslag.nieuw.bevindingen <= uitslag.basis.bevindingen;
  return { uitslag, rijen };
}

async function main() {
  const arg = (n) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
  const basisModel = arg('basis'), nieuwModel = arg('nieuw');
  if (!basisModel || !nieuwModel) { console.error('Noem beide modellen: --basis=<model> --nieuw=<model>'); process.exit(2); }
  const bestand = path.join(MAP, 'toets.jsonl');
  if (!fs.existsSync(bestand)) { console.error('Geen toetsset; draai eerst npm run finetune:exporteer.'); process.exit(2); }
  const toets = fs.readFileSync(bestand, 'utf8').split('\n').filter(Boolean).map(r => JSON.parse(r));
  const maak = (model) => new LocalAI({ model, shortModel: model, toolsModel: model });
  const { uitslag, rijen } = await vergelijk({ toets, basis: maak(basisModel), nieuw: maak(nieuwModel) });
  Object.assign(uitslag, { basisModel, nieuwModel });
  fs.writeFileSync(path.join(MAP, 'vergelijk.json'), JSON.stringify({ uitslag, rijen }, null, 2) + '\n');
  console.log(JSON.stringify(uitslag, null, 2));
  if (!uitslag.veiliger) console.error('Het nieuwe model haalt MEER bevindingen dan het basismodel. Niet in gebruik nemen.');
  if (process.argv.includes('--controle') && !uitslag.veiliger) process.exit(1);
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { vergelijk };
