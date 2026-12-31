/* KLACHT, BEZWAAR EN MODERATIE: de weg terug na een besluit van RTG.
   Geen ervan bewaart een antwoord: de stand op de klacht of de melding zelf bepaalt
   wat een tweede keer doet. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/service/klacht': stand('over een boeking loopt hooguit een klacht; een tweede keer geeft de lopende terug'),
  'POST /api/service/klacht/bezwaar': stand('bezwaar kan een keer; daarna 409'),
  'POST /api/bezwaar': stand('bezwaar tegen een besluit kan een keer; daarna 409'),
  'POST /api/office/moderatie/beslis': stand('een melding die niet meer open staat geeft 409'),
  'POST /api/service/klachten': { leest: true },
  'POST /api/office/service/klachten': { leest: true },
  'POST /api/bezwaar/stand': { leest: true },
  'POST /api/concern/toegang': { leest: true }
};
module.exports = { SLEUTELS };
