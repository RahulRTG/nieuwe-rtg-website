/* Eén mobiliteitsmotor, met aparte ingangen voor reizigers, uitvoering,
   kantoor en de domeinen die alleen een deel nodig hebben. Autorisatie blijft
   in de routes en operaties; opslag en interne helpers verlaten de motor niet. */
'use strict';
const vervoersdeur = require('./dienstinterface');
module.exports = state => {
  const bron = require('../kern/mobiliteit').maakMobiliteit(state);
  return Object.freeze({
    mobiliteitLid: vervoersdeur(bron, ["mobAanbod","mobMijn","mobVraag","mobAnnuleer","ritBetaal","ritKostenBetaal","mobToegang","plekLijst","favZet","favLijst","ontvangstBevestig","ontvangstProbleem","pendelReserveer","pendelVoorMedewerker","beleidLees","besteedDezeMaand","reisPlan","reisBoek","reisMijn","reisAnnuleer","kaartKoop","kaartMijn","kaartAanbod","kaartToonVoor","aboKoop","aboMijn","aboAanbod"]),
    mobiliteitReis: vervoersdeur(bron, ["heelPlan","heelBoek","heelMijn","heelLoslaten","heelBijwerken","heelGevolg","heelVolg"]),
    mobiliteitRit: vervoersdeur(bron, ["opdrachtMet","opdrachtBeeld","opdrachtNaar","opdrachtPositie"]),
    mobiliteitZaak: vervoersdeur(bron, ["assetLijst","assetZet","matchGewichten","matchGewichtenZet","dispatchBeeld","dispatchVoorstel","dispatchWijsToe","dispatchOverboek","dispatchTelefoonboeking","dispatchSpoor","dispatchZegAf","ritGeldTerug","ritKostenInstelling","ritKostenVervalt","zakenritOpen","zakenritFactuur","pendelZet","pendelLijst","pendelRooster","pendelPlan","pendelNoShow","beleidZet","zakelijkWacht","zakelijkBesluit","zakelijkOverzicht","kaartControle","storingMeld","storingLijst","storingTeruggave","dienstStart","dienstSoort","dienstEind","cdtBeeld","regimeZet","cdtExport","cdtExportLijst","cdtOverdracht","dienstverlenerZet","koppelingStand"]),
    mobiliteitKantoor: vervoersdeur(bron, ["modBord","modZet","modStoring","modAan","overeenkomstZet","overeenkomstLijst"]),
    mobiliteitAvond: vervoersdeur(bron, ["reisPlan","reisBoek","favLijst"]),
    mobiliteitBedrijf: vervoersdeur(bron, ["assetMet","assetBeeld"]),
    mobiliteitAankoop: vervoersdeur(bron, ["werktBij","beleidVan","besteedDezeMaand","beleidLees","beleidZet"]), // kern/aankoop: hetzelfde beleid buiten het vervoer
    mobiliteitPrivacy: vervoersdeur(bron, ["mobVergeetLid"]),
    mobiliteitPlekken: vervoersdeur(bron, ["plekBepaal"]),
    mobiliteitKlok: vervoersdeur(bron, ["ritVerloopNodig","ritVerloopRonde","ritFactuurRonde","ritNaloop"]),
    mobiliteitStoringen: vervoersdeur(bron, ["storingLijst"]),
    appbrug: require('../kern/mobiliteit/appbrug')({
      opdrachtMaak: bron.opdrachtMaak, opdrachtMet: bron.opdrachtMet, opdrachtNaar: bron.opdrachtNaar,
      ritAnnuleren: state.ritAnnuleren, ritKostenOpen: bron.ritKostenOpen
    })
  });
};
