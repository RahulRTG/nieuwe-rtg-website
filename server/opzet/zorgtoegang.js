/* Beperkte interfaces voor opvang, ouders, anoniem aanbod en vakvoorstellen.
   De bestaande eigendoms- en bevoegdheidscontrole blijft in de domeindienst.
   Alleen de benoemde methoden worden gedeeld; bronopslag en de ophaler niet. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => Object.freeze({
  opvangKantoor: dienst(() => bronnen.opvangKantoor, ["bord","dienstZet","dossierLijst","dossierMaak","faseZet","locatieLijst","locatieZet"]),
  kinderopvangZaak: Object.freeze({
    ...dienst(bronnen.opvang, ["kindMeld","kindOphaal","nannyVraag","nannyZet","overzicht","verslagMaak"]),
    magZaak: supplier => bronnen.opvang().inrichting.magZaak(supplier)
  }),
  kinderopvangOuder: dienst(bronnen.opvangwijzer, ["mijn","overzicht","vraag","weg"]),
  vakschemaLid: dienst(bronnen.vakschema, ["aanvaard","mijn","weiger"]),
  vakschemaVakman: dienst(bronnen.vakschema, ["mijnVoorstellen","voorstel"]),
  kinderopvangAanbod: Object.freeze({
    overzicht() {
      // Deze bron heeft geen codenaamparameter en geeft nooit een eigen aanvraag terug.
      const bron = bronnen.opvangwijzer();
      if (!bron || typeof bron.overzicht !== 'function') throw new Error('Kinderopvangaanbod is niet beschikbaar.');
      const uit = bron.overzicht();
      return { opvangen: uit && uit.opvangen };
    }
  })
});
