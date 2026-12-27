/* Begrensde webhandelingen. Bezoek, ontwerp, atelier en beheer krijgen elk
   een eigen interface. De bestaande sessie-, eigendoms- en leidingpoorten
   blijven bij hun routes en domeinoperaties. Een ontwerp kan de etalage lezen
   zonder die te beheren; webbeheer krijgt geen publicatiehandelingen. */
'use strict';
function webdienst(bron, namen) {
  return Object.freeze(Object.fromEntries(namen.map(naam => {
    if (!bron || !Object.hasOwn(bron, naam) || typeof bron[naam] !== 'function')
      throw new Error('Webdienst is niet beschikbaar: ' + naam);
    return [naam, (...args) => Reflect.apply(bron[naam], bron, args)];
  })));
}
module.exports = bronnen => Object.freeze({
  webAtelier: Object.freeze({
    atelierweb: webdienst(bronnen.atelierweb, ["bewaar","fotoBewaar","fotoWeg","fotos","haal","lijst","verwijder","zetEtalage"])
  }),
  webBezoeker: Object.freeze({
    webmaker: webdienst(bronnen.webmaker, ["adresVanZaak","eigenaarVanAdres","gids","idVanAdres","open","telFormulier","zaakVanAdres","zoek"]),
    webplatform: webdienst(bronnen.webplatform, ["losSite","zaakInfo","zoekZaken"]),
    // het offerteblok op een site: aanvragen mag, beantwoorden of akkoord geven niet
    vakwerk: webdienst(bronnen.vakwerk, ["offerteVraag"])
  }),
  webOntwerper: Object.freeze({
    webmaker: webdienst(bronnen.webmaker, ["bewaar","fotoBewaar","fotoHerhaling","fotoWeg","fotos","haal","herstel","mijn","offline","plan","publiceer","slug","spoorVan","versies","verwijder","wacht","zetLive"]),
    webplatform: webdienst(bronnen.webplatform, ["genereerPersoon"]),
    webmakerAi: webdienst(bronnen.webmakerAi, ["schrijf"]),
    atelierweb: webdienst(bronnen.atelierweb, ["etalage","etalageHaal"])
  }),
  webBeheer: Object.freeze({
    webmaker: webdienst(bronnen.webmaker, ["cijfers","domein","webOverzicht"])
  }),
  webZaak: Object.freeze({
    webmaker: webdienst(bronnen.webmaker, ["bewaar","haal","herstel","mijn","offline","plan","publiceer","slug","spoorVan","versies","wacht","zetLive"]),
    webplatform: webdienst(bronnen.webplatform, ["genereer","recept","recepten"]),
    webmakerAi: webdienst(bronnen.webmakerAi, ["schrijf"])
  })
});
