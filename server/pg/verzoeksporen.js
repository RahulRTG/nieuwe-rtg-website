/* Conflictvaste requestmerge voor de twee algemene auditsporen.

   Onder het PostgreSQL-collectieslot nemen we uitsluitend
   aantoonbare TOEVOEGINGEN uit onze requestkopie over. Bestaande regels moeten
   bytegelijk en in dezelfde volgorde aanwezig blijven. Nieuwe regels krijgen
   daarna een verse verwijzing naar de actuele DB-kop. Een herschrijving,
   verwijdering of gebroken keten blijft dus een hard conflict. */
'use strict';

/* De twee sporen houden hun eigen ordening, retentie en mutatiecontract.
   Deze ingang bewaart de bestaande aanroepers en kiest alleen het spoor. */
const { mergeHandeling, handelingToevoegingen } = require('./verzoekspoor-handelingen');
const { mergeApiSpoor } = require('./verzoekspoor-api');
const { commandHeel } = require('./spoorketen');

function voegSpoorSamen(sleutel, basis, ons, hun) {
  if (sleutel === 'handelingLog') return mergeHandeling(basis, ons, hun);
  if (sleutel === 'apiSpoor') return mergeApiSpoor(basis, ons, hun);
  return null;
}

module.exports = { voegSpoorSamen, mergeHandeling, mergeApiSpoor, commandHeel, handelingToevoegingen };
