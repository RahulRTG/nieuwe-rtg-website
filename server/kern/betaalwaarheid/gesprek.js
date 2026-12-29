/* LOOPT ER NU EEN GESPREK MET DE BANK over deze terugbetaling, en mag er nog een beginnen?

   In dit proces weten we het zeker. Een andere server ziet het aan `bezigSinds`: dat ligt vast voordat de bank
   wordt gebeld en gaat er na haar antwoord weer af. Valt een server uit, dan blijft het staan; na twee minuten
   telt het niet meer. Dan te vroeg hervatten kan geen kwaad, want de bank kent de opdracht aan haar sleutel.

   Tot ze die sleutel vergeet (./herstartgrens.js). Daarna is dezelfde vraag een nieuwe terugbetaling, dus een
   opdracht zonder antwoord van een dag oud gaat naar een mens (./terugveeg.js) en niet nog eens naar de bank.

   DIE DAG BEGINT BIJ DE EERSTE POGING DIE DE BANK KAN HEBBEN BEREIKT (`naarBankAt`). Hield een grendel van ons zelf
   haar tegen (`nietVerstuurd`), dan kent de bank de sleutel niet, valt er niets na te kijken en mag dezelfde
   opdracht later gewoon verder. */
'use strict';
const { HORIZON_MS } = require('./herstartgrens');
const GESPREK_MS = 2 * 60000;

module.exports = (nuIso) => {
  const lopend = new Map(); // opdracht -> het gesprek in dit proces
  const oud = at => Date.parse(nuIso()) - Date.parse(at);
  const bezig = op => lopend.has(op.id) || (!!op.bezigSinds && oud(op.bezigSinds) < GESPREK_MS);
  const kentSinds = op => (op.naarBankAt === undefined ? op.at : op.naarBankAt); // van voor dit veld: vanaf het begin
  const teOud = op => op.status === 'VASTGELEGD' && !bezig(op) && !!kentSinds(op) && oud(kentSinds(op)) >= HORIZON_MS;
  return { lopend, bezig, kentSinds, teOud };
};
