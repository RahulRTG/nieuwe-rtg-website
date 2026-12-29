#!/usr/bin/env node
/* KEUREN: een mens van RTG leest elk concept en zegt ja of nee.

   Dit is de stap die het verschil maakt tussen "een model leert van een ander
   model" en "een model leert van RTG". Toon, eerlijkheid en de grens van wat
   een AI mag zeggen worden HIER bewaakt; de poort vangt alleen patronen.

   Een concept met een bevinding van de poort kan niet worden goedgekeurd: pas
   het eerst aan in finetune/voorbeelden.jsonl, of wijs het af. Een aanpassing
   na een goedkeuring maakt die goedkeuring ongeldig (zie voorraad.js).

   Draai:  npm run finetune:keur -- --door=<naam of initialen>
   Per concept: j = goedkeuren, n = afwijzen (met reden), o = overslaan, s = stoppen. */
'use strict';
const readline = require('readline');
const voorraad = require('../lib/fijnafstemming/voorraad');
const { keurVoorbeeld } = require('../lib/fijnafstemming/poort');

function toon(vb, bev) {
  const regels = ['', '─'.repeat(72), vb.id + ' · ' + vb.pas + (vb.thema ? ' · ' + vb.thema : '')];
  for (const m of vb.messages) regels.push('', (m.role === 'user' ? 'LID' : 'RTG') + ':', m.content);
  regels.push('');
  if (bev.length) regels.push('POORT: ' + bev.map(b => b.code + ' (' + b.uitleg + ')').join('; '), 'Dit concept kan alleen worden afgewezen of eerst aangepast.');
  return regels.join('\n');
}

async function main() {
  const a = process.argv.find(x => x.startsWith('--door='));
  const door = a ? a.slice(7).trim() : '';
  if (!door) { console.error('Zeg wie er keurt: npm run finetune:keur -- --door=<naam>'); process.exit(2); }
  const lijst = voorraad.lees();
  const open = lijst.map((v, i) => [v, i]).filter(([v]) => v.status === 'concept');
  if (!open.length) { console.log('Geen concepten om te keuren.'); return; }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const vraag = (q) => new Promise(r => rl.question(q, x => r(String(x || '').trim().toLowerCase())));
  let gekeurd = 0;
  for (const [vb, i] of open) {
    const bev = keurVoorbeeld(vb);
    console.log(toon(vb, bev));
    const keuze = await vraag(bev.length ? '[n]ee, [o]verslaan, [s]toppen: ' : '[j]a, [n]ee, [o]verslaan, [s]toppen: ');
    if (keuze === 's') break;
    if (keuze === 'j' && !bev.length) { lijst[i] = voorraad.keur(vb, { door, akkoord: true }); gekeurd++; }
    else if (keuze === 'n') {
      const reden = await vraag('reden (kort): ');
      lijst[i] = voorraad.keur(vb, { door, akkoord: false, reden: reden || 'afgewezen' }); gekeurd++;
    }
    voorraad.schrijf(lijst);
  }
  rl.close();
  console.log('\n' + gekeurd + ' gekeurd. Commit finetune/voorbeelden.jsonl, zodat vastligt wie wat goedkeurde.');
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
