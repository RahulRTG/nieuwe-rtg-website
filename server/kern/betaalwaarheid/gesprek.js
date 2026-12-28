/* LOOPT ER NU EEN GESPREK MET DE BANK over deze terugbetaling, en mag er nog een beginnen?

   In dit proces weten we het zeker. Een andere server ziet het aan `bezigSinds`: dat ligt vast voordat de bank
   wordt gebeld en gaat er na haar antwoord weer af. Valt een server uit, dan blijft het staan; na twee minuten
   telt het niet meer. Dan te vroeg hervatten kan geen kwaad, want de bank kent de opdracht aan haar sleutel.

   Tot ze die sleutel vergeet (./herstartgrens.js). Daarna is dezelfde vraag een nieuwe terugbetaling, dus een
   opdracht zonder antwoord van een dag oud gaat naar een mens (./terugveeg.js) en niet nog eens naar de bank. */
'use strict';
const { HORIZON_MS } = require('./herstartgrens');
const GESPREK_MS = 2 * 60000;

module.exports = (nuIso) => {
  const lopend = new Map(); // opdracht -> het gesprek in dit proces
  const oud = at => Date.parse(nuIso()) - Date.parse(at);
  const bezig = op => lopend.has(op.id) || (!!op.bezigSinds && oud(op.bezigSinds) < GESPREK_MS);
  const teOud = op => op.status === 'VASTGELEGD' && !bezig(op) && oud(op.at) >= HORIZON_MS;
  return { lopend, bezig, teOud };
};
