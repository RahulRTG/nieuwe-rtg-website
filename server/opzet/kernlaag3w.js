/* DE KERN SAMENSTELLEN -- deel 3w: de vier wereldlagen (reizen, kantoor,
   sociaal, geld). Uit deel 3 geknipt op de 10 kB-grens; dit is de naad, want
   deze vier zijn puur leeslagen -- ze bezitten niets, schrijven nooit en lezen
   de kern laat. Gemount NA kernlaag3 en VOOR kernlaag3b (zie server.js);
   geldbeleid en geldgraaf in 3b bouwen op de geldwereld hier. */
'use strict';

module.exports = (kern, hulp) => {
/* Het bewijsvlak is de control plane onder alle werelden. Het bezit geen
   domeindata en staat hier alleen als gedeelde inspectie-/uitvoerprimitive. */
kern.trustEvidence = require('../kern/bewijsvlak/runtime').current();
/* RTG Reizen (kern/reiswereld.js): de samenhanglaag over de reiswereld -- laag 2
   uit PLATFORM.md. Hij bezit niets en schrijft nooit; hij haalt uw komende reis
   op uit de domeinen zelf (verblijf, reisbureau, luchthaven). Krijgt daarom de
   hele kern mee en leest die laat, want hij hangt aan lagen die in dezelfde
   ronde worden samengesteld. */
Object.assign(kern, require('../kern/reiswereld').maakReiswereld({ kern }));
/* DE REIS (kern/reizen.js): fase 1 van REIZEN.md -- de losse regels van de
   reiswereld gegroepeerd tot reizen. Leest uitsluitend `reiswereld.komend()` en
   nooit de domeinen zelf, want anders zijn er twee plekken die weten wat er in
   uw agenda staat. Bezit geen boeking; wat hij niet kan plaatsen legt hij los
   met de reden erbij. */
Object.assign(kern, require('../kern/reizen').maakReizen({ kern }));
/* Wat er op de bestemming echt te regelen is; leest de eigenaren, bezit niets. */
Object.assign(kern, require('../kern/bestemmingsaanbod').maakBestemmingsaanbod({ kern }));
/* Een reis, een nummer, een lijst; ook deze leest alleen. */
Object.assign(kern, require('../kern/reisoverzicht').maakReisoverzicht({ kern }));
/* RTG Kantoor (kern/kantoorwereld.js): dezelfde laag, maar dan over de
   kantoorwereld -- agenda, taken, documenten en gedeelde bestanden. Ook deze
   bezit niets en schrijft nooit; werken doet u in de specialist. Dezelfde
   late lezing van de kern om dezelfde reden. */
Object.assign(kern, require('../kern/kantoorwereld').maakKantoorwereld({ kern }));
/* RTG Sociaal (kern/socialewereld.js): dezelfde laag over de sociale wereld --
   gesprekken die op antwoord wachten, aanstaande bijeenkomsten, en wat er in
   uw kring geplaatst is. Ook deze bezit niets en schrijft nooit. */
Object.assign(kern, require('../kern/socialewereld').maakSocialeWereld({ kern }));
/* RTG Geld (kern/geldwereld.js): dezelfde laag over de geldwereld -- wallet,
   verrekeningen, toezeggingen. Bezit niets, schrijft nooit, en telt vooral
   niets zelf op wat een domein al optelt. Geldbeleid en geldgraaf mounten
   direct hierna in ./kernlaag3b.js: de omvangregel hield ze hier weg. */
Object.assign(kern, require('../kern/geldwereld').maakGeldwereld({ kern }));
/* Het Experience Platform projecteert deze wereldlagen en de later gemounte
   levenslijn. Het krijgt de kern daarom bij referentie en leest pas per
   verzoek; het wordt nooit een tweede eigenaar van hun gegevens. */
Object.assign(kern, require('../kern/experience').maakExperience({
  kern, db: hulp.db, save: hulp.save, crypto: hulp.crypto,
  bijeen: hulp.bijeen, inBundel: hulp.inBundel, bewerkCollectie: hulp.bewerkCollectie
}));
/* PersonalOS is de compositielaag BOVEN de bestaande catalogus, Authority
   Engine en accountvoorkeuren. Hij krijgt geen AI en bezit geen domeindata. */
const { personalOS } = require('../kern/personalos').maakPersonalOS({
  accounts: hulp.accounts, functieStand: hulp.functieStand, crypto: hulp.crypto,
  toegankelijkVan: kern.toegankelijkVan
});
kern.experience.personalOS = personalOS;
require('./living-world')(kern, hulp);
/* RTG Neiging (kern/neiging/, NEIGING.md): de persoonlijke laag. Hij
   staat NAAST het Experience Platform en niet erin, want hij doet het
   omgekeerde: experience PROJECTEERT domeinwaarheid en bezit niets, neiging
   bewaart als enige het ene ding dat geen domein bezit -- wat een mens leuk
   vindt. Hij krijgt de kern met opzet NIET mee: deze laag leest geen enkel
   ander domein, en dat is een eigenschap van de bedrading en niet van de
   discipline van wie hem aanroept. */
Object.assign(kern, require('../kern/neiging')({
  db: hulp.db, save: hulp.save, crypto: hulp.crypto
}));
};
