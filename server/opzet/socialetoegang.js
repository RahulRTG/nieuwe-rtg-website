/* Sociale routes en aangrenzende domeinen krijgen eigen onveranderlijke
   ingangen. Projecties lezen alleen verbindingen; codelezers kunnen geen
   contactcode uitgeven of intrekken. Codenaamresolutie blijft de bestaande
   gedeelde identiteitstaal. Relatie-, ouder- en toestemmingscontroles blijven
   bij de sociale motor en de bestaande routepoorten. */
'use strict';
const socialeDeur = require('./dienstinterface');
module.exports = bron => Object.freeze({
  sociaalLid: socialeDeur(bron, ["dmSleutel","isGeblokkeerd","socialConnecties","zijnVrienden"]),
  sociaalRoutes: socialeDeur(bron, ["belSpoor","blokkeer","connectieTussen","dagOpdracht","gemisteOproepen","socialBeeindig","deblokkeer","dmSleutel","isGeblokkeerd","kindContacten","kindVerwijder","liveKijk","liveMaak","liveTrekIn","liveVerbind","meldMisbruik","mijnBlokkades","ouderVerbind","pinKaart","pinUit","pinVerbind","pinVernieuw","pinZoek","snapOpenen","snapSturen","snapsVoor","socialAntwoord","socialConnecties","socialDm","socialDmSend","socialGoedkeur","socialIntrek","socialTeKeuren","socialVerbind","socialZoek","verbActief","verhaalBekijken","verhaalPlaatsen","verhalenVoor"]),
  sociaalSpelers: socialeDeur(bron, ["socialConnecties"]),
  sociaalWeb: socialeDeur(bron, ["connectieTussen","verbActief"]),
  sociaalWereld: socialeDeur(bron, ["zijnVrienden"]),
  sociaalNetwerk: socialeDeur(bron, ["connectieTussen","socialVerbind","statusVan","zijnVrienden"]),
  sociaalRelaties: socialeDeur(bron, ["zijnVrienden","connectieTussen","verbActief","soortVan","isGeblokkeerd","sociaalRate","socialZoek","dmSleutel"]),
  sociaalInzage: socialeDeur(bron, ["socialConnecties"]),
  sociaalCodeLezer: socialeDeur(bron, ["handleVanPin","pinNormaliseer","pinZoek","liveKijk","statusVan"])
});
