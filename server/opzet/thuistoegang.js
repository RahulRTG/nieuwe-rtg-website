/* Beperkte interfaces voor leden en zaakhosts.
   De bestaande eigendoms- en bevoegdheidscontrole blijft in de domeindienst.
   Alleen de benoemde methoden worden gedeeld; bronopslag en de ophaler niet. */
'use strict';
const dienst = require('./dienstlezing');
module.exports = bronnen => Object.freeze({
  thuisLid: dienst(bronnen.thuis, ["thuisAnnuleer","thuisBericht","thuisBerichten","thuisBeslis","thuisBetaal","thuisBlokkeer","thuisBoek","thuisCheckin","thuisCheckuit","thuisCoHost","thuisDetail","thuisHostAnnuleer","thuisHostBord","thuisHuisReviews","thuisHuisZet","thuisMijnHuizen","thuisMijnReizen","thuisReview","thuisRondAf","thuisSlimmePrijs","thuisTypes","thuisWensLijst","thuisWensToggle","thuisZakelijkZet","thuisZoek"]),
  thuisZaak: dienst(bronnen.thuis, ["thuisBericht","thuisBerichten","thuisBeslis","thuisBlokkeer","thuisCheckuit","thuisHostAnnuleer","thuisHostBord","thuisHuisZet","thuisMijnHuizen","thuisReview","thuisRondAf","thuisSlimmePrijs","thuisZakelijkBord","thuisZakelijkZet"])
});
