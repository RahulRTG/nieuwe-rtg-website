/* Veiligheidsroutes, het stille lidcodewoord, meldingen en bewaarbeleid
   krijgen elk hun eigen onveranderlijke toegang. Klok en opslag blijven bij
   de veiligheidskern; deze interfaces vervangen geen sessie- of kringcontrole. */
'use strict';
const veiligheidsdeur = require('./dienstinterface');
module.exports = bron => Object.freeze({
  veiligheidRoutes: veiligheidsdeur(bron, ["alarmAfsluiten","alarmSlaan","codewoordCheck","codewoordProef","codewoordSchakel","codewoordStand","codewoordWissen","codewoordZetten","kringAanpassen","kringMailToevoegen","kringMailVerwijderen","kringToevoegen","kringToon","kringVerwijderen","momentMaak","momentMijn","momentPauze","momentStatus","momentStop","momentVoorBedrijf","plekMelden","rustAan","rustStand","rustUit","veiligBeeld","veiligCheckin","wachtStart","wachtStop","wachtVerlengen","wachtenVan"]),
  veiligheidLezen: veiligheidsdeur(bron, ["wachtenVan"]),
  veiligheidLid: veiligheidsdeur(bron, ["codewoordCheck","veiligVergeet"]),
  veiligheidBewaren: veiligheidsdeur(bron, ["veiligVergeetSosPosities","veiligVergeetVerlopenPlekken"]),
  veiligheidMeldingen: veiligheidsdeur(bron, ["rustMagDoor"])
});
