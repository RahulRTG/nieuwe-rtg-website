/* EEN VAK IN EEN EIGEN COLLECTIE, met lezen en schrijven uit elkaar. Gebruikt door de
   kostenlaag (db.data.kosten) en de economielaag eronder (db.data.economie), die elk een
   aantal vakken in een collectie bezitten: tarieven, grenzen, perioden, relaties.

   Zo'n vak werd aangemaakt bij de eerste keer KIJKEN. De verbruiksgrens
   (kern/kosten/grens.js) kijkt voor elke modelaanroep van het hele huis; op een verse
   PostgreSQL-database werd zo'n kijkbeurt een schrijfactie die niemand had bevestigd, en dan
   eindigt het verzoek van een ander in een 500 (gevonden op 22 december 2026 bij de
   marketingafdelingen met een eigen model).

   `kijk()` maakt niets aan: wat er niet is, is leeg en vluchtig. `bak()` is voor wie
   schrijft, en die roept daarna save() (zelfde afspraak als ./eigencollectie.js). */
'use strict';

module.exports = ({ d, kijkD }, naam, lijst) => {
  const past = (x) => (lijst ? Array.isArray(x) : !!x && typeof x === 'object');
  const leeg = () => (lijst ? [] : {});
  return {
    kijk() { const x = kijkD()[naam]; return past(x) ? x : leeg(); },
    bak() { const k = d(); if (!past(k[naam])) k[naam] = leeg(); return k[naam]; }
  };
};
