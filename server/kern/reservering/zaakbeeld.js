/* WAT DE ZAAK VAN EEN TAFELRESERVERING ZIET (kern/reservering): op haar bord, in
   de tafelplanning, in het dossier, op de Zaakdoos en als antwoord op elke
   handeling. Overal dezelfde lijst, want een antwoord dat ruimer is dan het bord
   is een achterdeur naar het record.

   EEN WITTE LIJST. Op een vervangende aanvraag bewaart RTG wie er al nee zei en
   welke boeking hij vervangt (../ervaring/tafel-vervang.js), en op elke
   reservering de sleutel van het lid. Dat gaat de zaak niet aan. Een veld dat er
   later bij komt, blijft bij RTG tot iemand het hier bewust bijzet. De kamers
   hebben hun eigen lijst in ../verblijf/receptie.js. */
'use strict';
const aanbetaling = require('./aanbetaling');

const VELDEN = Object.freeze([
  'id', 'supplierCode', 'customerCodename', 'datum', 'tijd', 'personen', 'notitie', 'zorg',
  'status', 'tafel', 'walkIn', 'at', 'beslotenAt',
  // het gesprek over een andere tijd, en de aanvraag die op een manager wacht
  'gevraagdeTijd', 'tegenvoorstel', 'doorgezet', 'antwoordTot',
  // de zaak annuleerde zelf, met deze reden
  'geannuleerdDoor', 'annuleerReden',
  // de spelregels uit ./beleid.js
  'perDirect', 'lastMinute', 'bedenktijdTot', 'definitief', 'aanbetalingCenten', 'aanbetaald', 'annuleerBoeteCenten'
]);

function zaakbeeld(r) {
  const beeld = {};
  for (const veld of VELDEN) if (r[veld] !== undefined) beeld[veld] = r[veld];
  // het geld als stand en uitleg; de codenaam van de betaler blijft bij RTG
  if (r.aanbetaling) beeld.aanbetaling = aanbetaling.beeld(r);
  return beeld;
}

module.exports = { zaakbeeld };
