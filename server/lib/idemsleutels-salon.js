/* Salon claimt en verzilvert binnen de eigen posts-transactie. Uitgifte en
   rotatie staan in idemsleutels-nooit omdat hun kale antwoord niet cachebaar
   is; deze twee mutaties moeten eveneens altijd het actuele domeinoordeel
   krijgen in plaats van een generiek oud antwoord. Ook ondertitels zijn een
   actuele keuze: de uploadkamer bewaakt A-B-A en een verouderd modelantwoord.
   Alleen het nog actuele modelwerk wordt daar zelf ontdubbeld. */
'use strict';
const SLEUTELS = {
  'POST /api/salon/ondertitels': { nietIdempotent: true,
    waarom: 'een nieuwe keuze vervangt de actuele ondertitels; A-B-A moet A herstellen. De uploadkamer ontdubbelt alleen het actuele modelwerk en weigert een verouderd modelantwoord' },
  'POST /api/salon/deal/claim/intrek': { nietIdempotent: true,
    waarom: 'de Salon-kern bindt lid, claim en expliciete sleutel duurzaam en moet de actuele ingetrokken stand beoordelen' },
  'POST /api/supplier/salon/producten': { leest: true },
  'POST /api/supplier/salon/deal/redeem': { nietIdempotent: true,
    waarom: 'verzilvering consumeert de bearer eenmalig; alleen de Salon-kern kan een exacte retry van een tweede poging onderscheiden' }
};
module.exports = { SLEUTELS };
