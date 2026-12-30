/* WAAR EEN MELDING OVER INHOUD KAN LIGGEN. RTG Clips, Theater, Podium en Vonk houden
   hun meldingen in hun eigen lijst; dat blijft zo. Elk domein schrijft hier in hoe een
   medewerker erbij komt, en kern/moderatie-media.js leest dat. Zo kent de wachtrij geen
   enkele lijst van een ander, en opent hij geen tweede deur naar die opslag.

   Per database een eigen kaart: twee werelden in een proces (de toetsen) delen niets.

   Een bron is: { naam, scherm, rijen(), idVan(melding), item(id), haal(id), zet(weg),
   wis(weg) }. `haal` neemt iets uit het zicht en geeft terug wat nodig is om het weer neer
   te zetten; `zet` doet dat, `wis` ruimt het voorgoed op. Een bron met `persoon` heeft
   niets om weg te halen. */
'use strict';
const perDb = new WeakMap();
function moderatieBronnen(db) {
  if (!perDb.has(db)) perDb.set(db, new Map());
  return perDb.get(db);
}
/* Voor wie inschrijft. kern/vergeten/eigenladen.js bouwt een kern met alleen de opslag, om te
   wissen: zo'n halve kern mag de echte bron niet verdringen. */
const inschrijven = (db, codenaamVan) => (typeof codenaamVan === 'function' ? moderatieBronnen(db) : new Map());
module.exports = Object.assign(moderatieBronnen, { inschrijven });
