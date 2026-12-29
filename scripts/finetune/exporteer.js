#!/usr/bin/env node
/* EXPORTEREN: de goedgekeurde voorbeelden als trainings- en toetsset.

   Alleen wat een mens goedkeurde, wat sindsdien niet is gewijzigd en wat de
   poort nu nog steeds schoon vindt. Al het andere wordt geteld en met de reden
   genoemd: een voorbeeld dat stil wegvalt is een voorbeeld waarvan niemand
   weet dat het er niet in zit.

   De toetsset (standaard 10%) wordt NOOIT getraind. Daarmee meet
   `npm run finetune:vergelijk` of het getrainde model beter werd op vragen die
   het nog niet zag.

   Uitvoer (buiten git, .release/ staat in .gitignore):
     .release/finetune/train.jsonl   {"messages":[system,user,assistant,...]}
     .release/finetune/toets.jsonl
     .release/finetune/verantwoording.json

   Draai:  npm run finetune:exporteer
           npm run finetune:exporteer -- --minimum=50   (standaard 200) */
'use strict';
const fs = require('fs');
const path = require('path');
const voorraad = require('../lib/fijnafstemming/voorraad');
const { systeemVoor } = require('../lib/fijnafstemming/systeem');

const UIT = path.join(__dirname, '..', '..', '.release', 'finetune');

function exporteer(lijst, { toetsdeel, systeem } = {}) {
  const sys = systeem || systeemVoor;
  const train = [], toets = [], weggelaten = {};
  for (const vb of lijst) {
    const reden = voorraad.waaromNiet(vb);
    if (reden) { weggelaten[reden] = (weggelaten[reden] || 0) + 1; continue; }
    const regel = { messages: [{ role: 'system', content: sys(vb.pas) }].concat(vb.messages) };
    /* Splitsen op het ZAAD, niet op het voorbeeld: twee varianten van dezelfde
       vraag mogen niet over training en toets verdeeld worden, anders toetst
       de toets een vraag die het model al zag. */
    (voorraad.inToets((vb.bron && vb.bron.zaad) || vb.id, toetsdeel) ? toets : train).push(Object.assign({ id: vb.id, pas: vb.pas }, regel));
  }
  const perPas = {};
  for (const r of train) perPas[r.pas] = (perPas[r.pas] || 0) + 1;
  return { train, toets, verantwoording: { totaal: lijst.length, train: train.length, toets: toets.length, perPas, weggelaten } };
}

function main() {
  const a = process.argv.find(x => x.startsWith('--minimum='));
  const minimum = a ? Number(a.slice(10)) : 200;
  const { train, toets, verantwoording } = exporteer(voorraad.lees());
  console.log(JSON.stringify(verantwoording, null, 2));
  if (train.length < minimum) {
    console.error('Te weinig goedgekeurde voorbeelden om te trainen: ' + train.length + ' van minimaal ' + minimum +
      '. Er is niets geschreven. Met te weinig voorbeelden leert een model vooral die paar antwoorden uit het hoofd.');
    process.exit(1);
  }
  fs.mkdirSync(UIT, { recursive: true });
  /* De toetsset houdt id en pas: finetune:vergelijk heeft de pas nodig om de
     toon te keuren. Trainingsbibliotheken lezen alleen `messages`. */
  const jsonl = (rs, metPas) => rs.map(r => JSON.stringify(metPas ? { id: r.id, pas: r.pas, messages: r.messages } : { messages: r.messages })).join('\n') + '\n';
  fs.writeFileSync(path.join(UIT, 'train.jsonl'), jsonl(train, false));
  fs.writeFileSync(path.join(UIT, 'toets.jsonl'), jsonl(toets, true));
  fs.writeFileSync(path.join(UIT, 'verantwoording.json'), JSON.stringify(verantwoording, null, 2) + '\n');
  console.log('Geschreven naar ' + path.relative(process.cwd(), UIT));
}

if (require.main === module) main();
module.exports = { exporteer };
