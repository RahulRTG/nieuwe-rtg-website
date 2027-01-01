/* RTG Thuis, deel "geldstukken": EEN BEDRAG BOVEN DE GRENS VAN RTG PAY GAAT IN DELEN.
   Een boeking in RTG Pay is hooguit 5.000 euro (../pay/stand.js). Een duurder verblijf betaalt
   de gast in delen via RTG (besluit van 31 december 2026). Terugbetalen en uitbetalen gaan dan
   ook in stukken, elk met een eigen vaste sleutel: na een storing gaat alleen verder wat er
   nog niet was. Boven de 50.000 euro spreken gast en verhuurder de betaling zelf af. */
'use strict';
const MAX_BOEKING = 500000, MAX_TOTAAL = 10 * MAX_BOEKING;

const stukken = centen => { const uit = []; for (let c = centen; c > 0; c -= MAX_BOEKING) uit.push(Math.min(c, MAX_BOEKING)); return uit; };
// het eerste stuk houdt de sleutel die er altijd al was
const nr = (sleutel, i) => (i ? sleutel + ':' + (i + 1) : sleutel);

module.exports = { MAX_BOEKING, MAX_TOTAAL, stukken, nr };
