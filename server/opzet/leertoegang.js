/* Leer- en bibliotheekroutes krijgen alleen hun eigen handelingen.
   De lesmaker mag catalogi lezen maar geen app installeren; bijles leest het
   leerpaspoort maar schrijft geen onderwijsbewijs. Leeftijd, toestemming en
   authenticatie blijven bij de bestaande domein- en routepoorten.

   De bibliothecaris en schoolbibliotheken worden later opgebouwd dan sommige
   routers. Alleen de benoemde methode wordt daarom bij aanroep opgehaald;
   de afnemer krijgt de bron, ophaler of volledige dienst nooit in handen. */
'use strict';
function leerdienst(lees, namen) {
  return Object.freeze(Object.fromEntries(namen.map(naam => [naam, (...args) => {
    const bron = lees();
    if (!bron || !Object.hasOwn(bron, naam) || typeof bron[naam] !== 'function')
      throw new Error('Leerdienst is niet beschikbaar: ' + naam);
    return Reflect.apply(bron[naam], bron, args);
  }])));
}
module.exports = bronnen => Object.freeze({
  leerBibliotheek: Object.freeze({
    bibliothecaris: leerdienst(bronnen.bibliothecaris, ["adviseer"])
  }),
  leerBijles: Object.freeze({
    bijles: leerdienst(bronnen.bijles, ["gesprek","vraag"]),
    onderwijs: leerdienst(bronnen.onderwijs, ["mijn"])
  }),
  leerMateriaal: Object.freeze({
    leerstof: leerdienst(bronnen.leerstof, ["leerstofDag","leerstofHerhaalStart","leerstofHerhalen","leerstofLes","leerstofOefenAntwoord","leerstofOefenStart","leerstofPad","leerstofVakken"]),
    vervolg: leerdienst(bronnen.vervolg, ["examenAntwoord","examenStart"])
  }),
  leerLesmaker: Object.freeze({
    schoolbieb: leerdienst(bronnen.schoolbieb, ["catalogus"]),
    appbieb: leerdienst(bronnen.appbieb, ["catalogus"]),
    reisbieb: leerdienst(bronnen.reisbieb, ["catalogus"])
  }),
  leerLidApps: Object.freeze({
    appbieb: leerdienst(bronnen.appbieb, ["catalogus","installeer","mijnApps","overzicht","verwijder"]),
    reisbieb: leerdienst(bronnen.reisbieb, ["catalogus","installeer","lees","mijnApps","overzicht","verwijder"]),
    rtfbieb: leerdienst(bronnen.rtfbieb, ["catalogus","installeer","mijnApps","overzicht","verwijder"])
  }),
  leerOnderwijs: Object.freeze({
    onderwijs: leerdienst(bronnen.onderwijs, ["bewijsVan","doelBehaald","inschrijf","jaarOver","ladder","mijn"]),
    vervolg: leerdienst(bronnen.vervolg, ["advies"])
  }),
  leerGezinsbieb: Object.freeze({
    rtfbieb: leerdienst(bronnen.rtfbieb, ["appVan","catalogus","installeer","magZien","mijnApps","overzicht","verwijder","zichtbaar"]),
    bibliothecaris: leerdienst(bronnen.bibliothecaris, ["adviseer"])
  }),
  leerLeerling: Object.freeze({
    onderwijs: leerdienst(bronnen.onderwijs, ["bewijsVan","inschrijf","jaarOver","ladder","mijn"]),
    leerstof: leerdienst(bronnen.leerstof, ["leerstofDag","leerstofHerhaalStart","leerstofHerhalen","leerstofLes","leerstofOefenAntwoord","leerstofOefenStart","leerstofPad","leerstofVakken"]),
    vervolg: leerdienst(bronnen.vervolg, ["advies","examenAntwoord","examenStart"]),
    bijles: leerdienst(bronnen.bijles, ["gesprek","vraag"])
  }),
  leerSchoolbieb: Object.freeze({
    schoolbieb: leerdienst(bronnen.schoolbieb, ["catalogus","installeer","mijnApps","overzicht","verwijder"]),
    beroepenbieb: leerdienst(bronnen.beroepenbieb, ["catalogus","installeer","mijnApps","overzicht","verwijder"])
  }),
  leerGeloofbieb: Object.freeze({
    bibliothecaris: leerdienst(bronnen.bibliothecaris, ["adviseer"])
  })
});
