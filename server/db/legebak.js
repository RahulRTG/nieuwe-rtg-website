/* EEN LEGE BAK IS GEEN WIJZIGING.

   Op een database waar nog niemand iets deed ontbreken de meeste collecties, en
   veel lezers leggen er bij hun eerste blik een klaar: een lege lijst, een lege
   kaart. De responsepoort (postgres-verzoeken.js) zag daarin een mutatie zonder
   save() en weigerde het verzoek, en zo gaf een verse installatie op honderden
   schermen een 500 (gemeten 28 december 2026, test/verse-database.pg.test.js).
   Wat zo'n lezer toevoegt is precies wat hij de volgende keer weer verzint: het
   hoeft niet bewaard te worden, en het antwoord zegt niets dat niet waar is.

   DE GRENS IS SMAL, MET OPZET.
   - Alleen leegte TOEVOEGEN. Wat er stond moet exact gelijk zijn gebleven, ook
     de lengte en de volgorde van een lijst: een lijst die leeg raakt is een echte
     wijziging, en een regel erbij ook.
   - Leeg is null, [] of een kaart met uitsluitend leegte. Niet 0, niet false en
     niet '': dat zijn standen, en daar betekent afwezig vaak juist "aan" of
     "onbegrensd". Wie zo'n stand zet en save() vergeet, strandt nog steeds.
   - Alleen zonder save(). Wie wel bewaart, bewaart ook zijn lege bak. */
'use strict';

function leeg(v) {
  if (v === null || v === undefined) return true;
  if (Array.isArray(v)) return v.length === 0;
  return typeof v === 'object' && Object.values(v).every(leeg);
}

/* Staat alles uit `basis` onveranderd in `na`, met hooguit leegte erbij? */
function alleenLeegteErbij(basis, na) {
  if (basis === undefined) return leeg(na);
  if (basis === null || na === null || typeof basis !== 'object' || typeof na !== 'object') return basis === na;
  if (Array.isArray(basis) !== Array.isArray(na)) return false;
  if (Array.isArray(basis)) return basis.length === na.length && basis.every((v, i) => alleenLeegteErbij(v, na[i]));
  return Object.keys(basis).every((k) => Object.hasOwn(na, k) && alleenLeegteErbij(basis[k], na[k])) &&
    Object.keys(na).every((k) => Object.hasOwn(basis, k) || leeg(na[k]));
}

/* Een wijziging zoals verzoekcontext.verzamelWijzigingen() hem levert. */
function isLegeBak(w) {
  return !!w.waardeBestaat && alleenLeegteErbij(w.basisBestaat ? JSON.parse(w.basisJson) : undefined, JSON.parse(w.waardeJson));
}
const zonderLegeBakken = (wijzigingen) => wijzigingen.filter((w) => !isLegeBak(w));

module.exports = { isLegeBak, zonderLegeBakken };
