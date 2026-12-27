/* De zegelketen van het command-journaal (kern/command/journaal.js) en het
   API-spoor nagerekend: elke regel draagt de zegel van de vorige (`vorig`) en
   van zichzelf (`zegel`). Een plek voor de requestmerge (pg/verzoeksporen.js)
   en de auditwacht (./auditwacht.js), zodat beide hetzelfde "heel" bedoelen. */
'use strict';

const crypto = require('node:crypto');

function zonder(regel, velden) {
  const uit = { ...(regel || {}) };
  for (const veld of velden) delete uit[veld];
  return uit;
}

function commandHash(regel) {
  return crypto.createHash('sha256').update(JSON.stringify(regel)).digest('hex').slice(0, 32);
}

function commandHeel(lijst) {
  const l = Array.isArray(lijst) ? lijst : [];
  for (let i = 0; i < l.length; i++) {
    const r = l[i];
    if (!r || !r.id || !r.zegel) return false;
    const kern = zonder(r, ['zegel']);
    if (commandHash(kern) !== r.zegel) return false;
    if (i > 0 && r.vorig !== l[i - 1].zegel) return false;
  }
  return true;
}

/* EEN ACTOR ERUIT EN DE KETEN OPNIEUW GEZEGELD, voor `wisActor` in
   kern/command/journaal.js. Geeft terug hoeveel regels het waren.

   EEN HELE KETEN KOMT ER HEEL UIT, EN EEN BREUK BLIJFT PRECIES WAAR ZIJ WAS. Alleen
   een regel die naar zijn voorganger wees, wijst daarna naar de nieuwe zegel van die
   voorganger, en alleen een zegel die klopte wordt opnieuw gezet. Kreeg elke regel
   een verse zegel, dan werd een regel van een ander die iemand had bijgesteld geldig
   doordat een lid zijn gegevens liet verwijderen. */
function wisUitKeten(lijst, wie, hash = commandHash) {
  let geraakt = 0;
  for (const r of lijst) if (r && r.actor === wie) geraakt++;
  if (!geraakt) return 0;
  let oud = lijst[0] ? lijst[0].vorig : null, nieuw = oud;
  for (const r of lijst) {
    if (!r) continue;
    const zegel = r.zegel, klopte = hash(zonder(r, ['zegel'])) === zegel;
    if (r.actor === wie) r.actor = 'gewist';
    if (r.vorig === oud) r.vorig = nieuw;
    if (klopte) r.zegel = hash(zonder(r, ['zegel']));
    oud = zegel; nieuw = r.zegel;
  }
  return geraakt;
}

module.exports = { zonder, commandHash, commandHeel, wisUitKeten };
